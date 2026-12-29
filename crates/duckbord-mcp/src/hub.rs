//! Between the agents and DuckBord in the browser: `duckbord hub`, one for the
//! whole computer. A page cannot open a pipe, only connect to a port, so this
//! waits for it at 127.0.0.1.
//!
//! Two kinds of visitors, told apart by their first bytes:
//! - The page: a WebSocket that must come from DuckBord's own address (the
//!   browser says which, and a page cannot lie about it) and prove its key.
//! - The agents' programs: they start with `DUCKBORD`, which no browser can
//!   send first, and prove a key that is in a file only the person can read.
//!
//! It runs only while the person allows it, and ends when nobody is there.

use std::collections::HashMap;
use std::io::{self, BufReader, Read};
use std::net::{Ipv4Addr, Shutdown, TcpListener, TcpStream};
use std::process;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tungstenite::handshake::server::{ErrorResponse, Request, Response};
use tungstenite::protocol::{Role, WebSocketConfig};
use tungstenite::{Message, WebSocket};

use crate::catalog::Catalog;
use crate::config::Web;
use crate::handshake::{hex, proves, random, sign, unhex, Side};
use crate::link::{self, LINE_MAX};

/// The same as in DuckBord (`controllers/agents/webLink.ts`).
pub const PORT: u16 = 47824;
/// What an agent's program says first.
pub const GREETING: &[u8] = b"DUCKBORD";
/// The only addresses whose pages may come in.
pub const SITE: &str = if crate::paths::QA {
    "http://localhost:5173"
} else {
    "https://devkalpha.github.io"
};

const CONNECTIONS: usize = 64;
const HANDSHAKE: Duration = Duration::from_secs(5);
/// How long a call waits for the page to come back (it reloads, it wakes up).
const PAGE: Duration = Duration::from_secs(8);
const ANSWER: Duration = Duration::from_secs(120);
const IDLE: Duration = Duration::from_secs(10 * 60);

/// The page that is linked now.
struct Page {
    id: u64,
    to: Sender<Value>,
    stream: TcpStream,
}

/// The calls the page has not answered, each with who waits for it.
type Pending = HashMap<u64, Sender<Value>>;

struct Hub {
    page: Mutex<Option<Page>>,
    arrived: Condvar,
    pending: Mutex<Pending>,
    ids: AtomicU64,
    visitors: AtomicUsize,
    used: Mutex<Instant>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|error| error.into_inner())
}

/// Runs until nobody needs it. Another hub that is already there is enough.
pub fn run() -> io::Result<()> {
    if !Web::load().enabled {
        return Ok(());
    }
    let listener = match TcpListener::bind((Ipv4Addr::LOCALHOST, PORT)) {
        Err(error) if error.kind() == io::ErrorKind::AddrInUse => return Ok(()),
        bound => bound?,
    };
    let hub = Arc::new(Hub {
        page: Mutex::default(),
        arrived: Condvar::new(),
        pending: Mutex::default(),
        ids: AtomicU64::new(1),
        visitors: AtomicUsize::new(0),
        used: Mutex::new(Instant::now()),
    });
    let watched = hub.clone();
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(5));
        let alone = watched.visitors.load(Ordering::Relaxed) == 0;
        // The person turned it off from another program.
        let off = !Web::load().enabled;
        if off || (alone && lock(&watched.used).elapsed() > IDLE) {
            process::exit(0);
        }
    });
    for stream in listener.incoming().flatten() {
        if hub.visitors.fetch_add(1, Ordering::Relaxed) >= CONNECTIONS {
            hub.visitors.fetch_sub(1, Ordering::Relaxed);
            continue;
        }
        let hub = hub.clone();
        thread::spawn(move || {
            // Whoever fails gets no reason: the connection ends.
            let _ = hub.receive(stream);
            hub.visitors.fetch_sub(1, Ordering::Relaxed);
            *lock(&hub.used) = Instant::now();
        });
    }
    Ok(())
}

/// Whether a request to open a WebSocket comes from DuckBord's own page.
// The size of the error is that of the answer tungstenite asks for.
#[allow(clippy::result_large_err)]
fn check(request: &Request, response: Response) -> Result<Response, ErrorResponse> {
    let header = |name: &str| {
        let mut all = request.headers().get_all(name).iter();
        let first = all.next().and_then(|value| value.to_str().ok());
        first.filter(|_| all.next().is_none())
    };
    // Another name for this computer is a page that disguises its address.
    let here = header("host") == Some(&format!("127.0.0.1:{PORT}"));
    let ours = header("origin").is_some_and(is_site);
    if here && ours && request.uri().path() == "/page" {
        return Ok(response);
    }
    let mut refused = ErrorResponse::new(None);
    *refused.status_mut() = tungstenite::http::StatusCode::FORBIDDEN;
    Err(refused)
}

fn is_site(origin: &str) -> bool {
    origin == SITE
        || (cfg!(debug_assertions)
            && std::env::var("DUCKBORD_SITE").is_ok_and(|site| site == origin))
}

impl Hub {
    fn receive(&self, stream: TcpStream) -> io::Result<()> {
        stream.set_nodelay(true)?;
        stream.set_read_timeout(Some(HANDSHAKE))?;
        stream.set_write_timeout(Some(HANDSHAKE))?;
        // Enough to tell them apart; the rest stays there to be read.
        let mut start = [0; 4];
        let until = Instant::now() + HANDSHAKE;
        while stream.peek(&mut start)? < start.len() {
            if Instant::now() > until {
                return Err(io::ErrorKind::TimedOut.into());
            }
            thread::sleep(Duration::from_millis(5));
        }
        if GREETING.starts_with(&start) {
            self.attend_agent(stream)
        } else {
            self.attend_page(stream)
        }
    }

    // ─── The page ───────────────────────────────────────────────────────────

    fn attend_page(&self, stream: TcpStream) -> io::Result<()> {
        let failed = |_| io::Error::from(io::ErrorKind::InvalidData);
        // Small until the page proves who it is.
        let small = WebSocketConfig::default()
            .max_message_size(Some(4 * 1024))
            .max_frame_size(Some(4 * 1024));
        let mut socket = tungstenite::accept_hdr_with_config(stream, check, Some(small))
            .map_err(|_| io::Error::from(io::ErrorKind::PermissionDenied))?;

        let mine = hex(&random());
        let say = |socket: &mut WebSocket<TcpStream>, message: Value| {
            socket
                .send(Message::text(message.to_string()))
                .map_err(failed)
        };
        say(&mut socket, json!({ "nonce": mine }))?;
        let hello = match socket.read().map_err(failed)? {
            Message::Text(text) => serde_json::from_str::<Value>(&text)?,
            _ => return Err(io::ErrorKind::InvalidData.into()),
        };
        let theirs = hello["nonce"].as_str().unwrap_or_default();
        let proof = hello["proof"].as_str().unwrap_or_default();
        let pairing = hello["pairing"] == json!(true);
        let mut web = Web::load();
        let key = if pairing {
            web.pairing_key()
        } else {
            web.page_key()
        };
        let key = key
            .filter(|key| {
                unhex(theirs).is_some() && proves(key, Side::Client, &mine, theirs, proof)
            })
            .ok_or(io::ErrorKind::PermissionDenied)?;
        if pairing {
            // Before the answer: a page that has it can already use it.
            web.finish_pairing(&sign(&key, Side::Key, &mine, theirs));
            web.save()?;
        }
        let answer = hex(&sign(&key, Side::Server, &mine, theirs));
        say(&mut socket, json!({ "proof": answer }))?;

        // On this one, before it is copied: on Windows a copy has limits of
        // its own, and the page would be cut off after a few quiet seconds.
        socket.get_ref().set_read_timeout(None)?;
        socket.get_ref().set_write_timeout(None)?;
        let stream = socket.get_ref().try_clone()?;
        socket.set_config(|config| {
            let max = usize::try_from(LINE_MAX).ok();
            config.max_message_size = max;
            config.max_frame_size = max;
        });
        // One half writes and the other reads, so neither waits for the other.
        // Reading only writes to answer a ping, which browsers never send.
        let mut writer = WebSocket::from_raw_socket(stream.try_clone()?, Role::Server, None);
        let (to, messages) = mpsc::channel::<Value>();
        thread::spawn(move || {
            for message in messages {
                if writer.send(Message::text(message.to_string())).is_err() {
                    let _ = writer.get_ref().shutdown(Shutdown::Both);
                    return;
                }
            }
        });

        let id = self.ids.fetch_add(1, Ordering::Relaxed);
        if let Some(old) = lock(&self.page).replace(Page { id, to, stream }) {
            let _ = old.stream.shutdown(Shutdown::Both);
        }
        self.arrived.notify_all();
        while let Ok(message) = socket.read() {
            let Message::Text(text) = message else {
                continue;
            };
            let Ok(answer) = serde_json::from_str::<Value>(&text) else {
                break;
            };
            let waits = answer["id"]
                .as_u64()
                .and_then(|id| lock(&self.pending).remove(&id));
            if let Some(waits) = waits {
                let _ = waits.send(answer);
            }
        }
        let mut page = lock(&self.page);
        if page.as_ref().is_some_and(|page| page.id == id) {
            *page = None;
            // Nobody will answer them: whoever waits hears that it closed.
            lock(&self.pending).clear();
        }
        Ok(())
    }

    /// Whether the page is there, waiting for it up to `wait`.
    fn page_within(&self, wait: Duration) -> Option<Sender<Value>> {
        let page = lock(&self.page);
        let (page, _) = self
            .arrived
            .wait_timeout_while(page, wait, |page| page.is_none())
            .unwrap_or_else(|error| error.into_inner());
        page.as_ref().map(|page| page.to.clone())
    }

    /// Takes one call to the page and brings its answer.
    fn ask_page(&self, agent: &str, message: &Value) -> Value {
        let failed = |text: &str| json!({ "ok": false, "text": text });
        let Some(to) = self.page_within(PAGE) else {
            return json!({ "ok": false, "text": "", "data": { "noPage": true } });
        };
        // An id of its own: every agent counts its calls from 1.
        let id = self.ids.fetch_add(1, Ordering::Relaxed);
        let (answer, waits) = mpsc::channel();
        lock(&self.pending).insert(id, answer);
        let call = json!({
            "id": id,
            "kind": message["kind"],
            "name": message["name"],
            "args": message["args"],
            "agent": agent,
        });
        let result = if to.send(call).is_err() {
            Err(mpsc::RecvTimeoutError::Disconnected)
        } else {
            waits.recv_timeout(ANSWER)
        };
        lock(&self.pending).remove(&id);
        match result {
            Ok(answer) => answer,
            Err(mpsc::RecvTimeoutError::Timeout) => failed(crate::desktop::LATE),
            Err(mpsc::RecvTimeoutError::Disconnected) => failed(crate::desktop::LOST),
        }
    }

    // ─── The agents' programs ───────────────────────────────────────────────

    fn attend_agent(&self, mut stream: TcpStream) -> io::Result<()> {
        let mut greeting = [0; GREETING.len()];
        stream.read_exact(&mut greeting)?;
        if greeting != GREETING {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let key = Web::load()
            .hub_key()
            .ok_or(io::ErrorKind::PermissionDenied)?;
        let mut stream = BufReader::new(stream);
        let agent = link::receive(&mut stream, &key, &Catalog::own().hash)?;
        let agent: String = agent.chars().take(30).collect();
        stream.get_ref().set_read_timeout(None)?;
        loop {
            let message: Value = serde_json::from_str(&link::read_line(&mut stream, LINE_MAX)?)?;
            *lock(&self.used) = Instant::now();
            let mut answer = match message["kind"].as_str() {
                Some("tool" | "step") => self.ask_page(&agent, &message),
                Some("status") => json!({
                    "ok": true,
                    "data": { "page": lock(&self.page).is_some() },
                }),
                _ => json!({ "ok": false, "text": "The hub does not know that." }),
            };
            answer["id"] = message["id"].clone();
            link::write_line(stream.get_mut(), &answer)?;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(host: &str, origins: &[&str], path: &str) -> bool {
        let mut request = Request::builder().uri(path).header("host", host);
        for origin in origins {
            request = request.header("origin", *origin);
        }
        check(&request.body(()).unwrap(), Response::new(())).is_ok()
    }

    #[test]
    fn only_duckbords_own_page_comes_in() {
        let here = "127.0.0.1:47824";
        assert!(request(here, &[SITE], "/page"));
        for origin in [
            "http://devkalpha.github.io",
            "https://devkalpha.github.io.evil.com",
            "https://evil.github.io",
            "https://devkalpha.github.io:8443",
            "null",
            "",
        ] {
            assert!(!request(here, &[origin], "/page"), "{origin}");
        }
        assert!(!request(here, &[], "/page"));
        assert!(!request(here, &[SITE, SITE], "/page"));
        assert!(!request("evil.com:47824", &[SITE], "/page"));
        assert!(!request(here, &[SITE], "/agent"));
    }
}
