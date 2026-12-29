//! DuckBord open in the browser, through the hub (hub.rs).

use std::io::{self, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream, ToSocketAddrs};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::config::Web as Config;
use crate::desktop::{CALL, LATE, LOST};
use crate::hub::{GREETING, PORT, SITE};
use crate::lang::{english, tr};
use crate::link::{Answer, Conversation, Kind, Lost};
use crate::system;

const NOT_PAIRED: &str = "Agents cannot use DuckBord on the web yet. The person has to run `duckbord web pair` in a terminal once, or turn it on in Terminal_Duck.";
const NO_PAGE: &str = "DuckBord is not open in the browser that was paired. It was opened: if the person sees another browser, they should open DuckBord in the paired one. Then try again.";

const NOT_SERVED: &str =
    "The trial page of DuckBord is not running. Run `npm run dev` in the folder of DuckBord.";

/// Where DuckBord on the web is; the released program knows only one.
fn site() -> String {
    if cfg!(debug_assertions) {
        if let Ok(site) = std::env::var("DUCKBORD_SITE") {
            return format!("{site}/");
        }
    }
    let folder = if crate::paths::QA { "" } else { "DuckBord/" };
    format!("{SITE}/{folder}")
}

/// Whether the page is there to be opened. Trial builds use the one the person
/// serves from the code of DuckBord, and the browser would only show an error.
fn is_served() -> bool {
    let Some(host) = SITE.strip_prefix("http://") else {
        return true;
    };
    host.to_socket_addrs().is_ok_and(|mut found| {
        found.any(|at| TcpStream::connect_timeout(&at, Duration::from_millis(400)).is_ok())
    })
}

/// The address of `board`, or of the main screen without one. A page that does
/// not have that board shows its main screen too.
fn address(board: Option<&str>) -> String {
    let is_id = |id: &&str| {
        (1..=64).contains(&id.len())
            && id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
    };
    board
        .filter(is_id)
        .map_or_else(site, |id| format!("{}#/b/{id}", site()))
}

fn connect(agent: &str, key: [u8; 32]) -> io::Result<Conversation> {
    let hub = SocketAddr::from((Ipv4Addr::LOCALHOST, PORT));
    let mut stream = TcpStream::connect_timeout(&hub, Duration::from_millis(500))?;
    stream.set_nodelay(true)?;
    stream.write_all(GREETING)?;
    Conversation::start(stream, key, agent)
}

/// Talks to the hub, starting it if it is not there.
fn conversation(agent: &str) -> Result<Conversation, String> {
    let key = Config::load().hub_key().ok_or(NOT_PAIRED)?;
    if let Ok(found) = connect(agent, key) {
        return Ok(found);
    }
    start_hub().map_err(|error| format!("The link with the browser did not start: {error}"))?;
    let until = Instant::now() + Duration::from_secs(3);
    loop {
        match connect(agent, key) {
            Ok(found) => return Ok(found),
            Err(error) if Instant::now() > until => {
                return Err(format!(
                    "The link with the browser is not there ({error}). Another program may be using port {PORT}."
                ))
            }
            Err(_) => thread::sleep(Duration::from_millis(30)),
        }
    }
}

pub fn start_hub() -> io::Result<()> {
    system::start(&system::own_program()?, &["hub"])
}

#[derive(Debug, Default)]
pub struct Web {
    kept: Mutex<Option<Conversation>>,
    /// When DuckBord was last opened: not one more tab for every call.
    opened: Mutex<Option<Instant>>,
}

impl Web {
    pub fn call(&self, agent: &str, kind: Kind, name: &str, args: &Value) -> Answer {
        let answer = self.ask(agent, kind, name, args);
        if answer.data["noPage"] != json!(true) {
            return answer;
        }
        {
            let mut opened = self.opened.lock().unwrap_or_else(|e| e.into_inner());
            if opened.is_none_or(|at| at.elapsed() > Duration::from_secs(120)) {
                *opened = Some(Instant::now());
                let _ = system::open_in_browser(&site());
            }
        }
        // The hub waits a little for the page each time.
        for _ in 0..3 {
            let answer = self.ask(agent, kind, name, args);
            if answer.data["noPage"] != json!(true) {
                return answer;
            }
        }
        Answer::failed(NO_PAGE)
    }

    /// Opens DuckBord in the browser of the person, at `board`. A page like any
    /// other: it needs no permission, and this program learns nothing from it.
    pub fn show(&self, board: Option<&str>) -> Result<(), String> {
        if !is_served() {
            return Err(NOT_SERVED.into());
        }
        *self.opened.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
        system::open_in_browser(&address(board))
            .map_err(|error| format!("The browser did not open: {error}"))
    }

    /// One try, for a page that was just opened: waits a little for it.
    pub fn ask(&self, agent: &str, kind: Kind, name: &str, args: &Value) -> Answer {
        // The person may have turned it off since the last call.
        if !Config::load().is_paired() {
            return Answer::failed(NOT_PAIRED);
        }
        loop {
            let kept = self.kept.lock().unwrap_or_else(|e| e.into_inner()).take();
            let reused = kept.is_some();
            let mut talk = match kept.map_or_else(|| conversation(agent), Ok) {
                Ok(talk) => talk,
                Err(text) => return Answer::failed(text),
            };
            match talk.call(kind, name, args, CALL) {
                Ok(answer) => {
                    *self.kept.lock().unwrap_or_else(|e| e.into_inner()) = Some(talk);
                    return answer;
                }
                Err(Lost::NotSent) if reused => {}
                Err(Lost::NotSent | Lost::Unknown) => return Answer::failed(LOST),
                Err(Lost::Late) => return Answer::failed(LATE),
            }
        }
    }

    /// Whether the paired page is open right now. Starts nothing.
    pub fn is_open(&self, agent: &str) -> bool {
        let Some(key) = Config::load().hub_key() else {
            return false;
        };
        connect(agent, key).is_ok_and(|mut talk| {
            talk.call(Kind::Own, "status", &json!({}), Duration::from_secs(2))
                .is_ok_and(|answer| answer.data["page"] == json!(true))
        })
    }
}

/// Opens DuckBord with a new pairing link and waits for the person's yes.
pub fn pair() -> Result<(), String> {
    let write = |error: io::Error| {
        if english() {
            format!("Could not save the permission: {error}")
        } else {
            format!("No se pudo guardar el permiso: {error}")
        }
    };
    let mut config = Config::load();
    let before = config.page_key();
    let key = config.start_pairing();
    config.save().map_err(write)?;
    start_hub().map_err(|error| {
        if english() {
            format!("Could not start the link: {error}")
        } else {
            format!("No se pudo iniciar el enlace: {error}")
        }
    })?;
    // After the #, so the key never leaves the browser.
    system::open_in_browser(&format!("{}#/agents/{key}", site())).map_err(|error| {
        if english() {
            format!("Could not open the browser: {error}")
        } else {
            format!("No se pudo abrir el navegador: {error}")
        }
    })?;
    let until = Instant::now() + Duration::from_secs(crate::config::PAIRING_SECONDS);
    while Instant::now() < until {
        thread::sleep(Duration::from_millis(500));
        let now = Config::load().page_key();
        if now.is_some() && now != before {
            return Ok(());
        }
    }
    Err(tr(
        "Nadie aceptó en el navegador. Vuelve a intentarlo con «duckbord web pair».",
        "Nobody accepted in the browser. Try again with «duckbord web pair».",
    )
    .into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_address_only_carries_an_id() {
        let main = address(None);
        assert!(address(Some("3f2a-1")).ends_with("/#/b/3f2a-1"));
        for bad in ["", "../x", "a/b", "a b", "a\"&calc", &"x".repeat(65)] {
            assert_eq!(address(Some(bad)), main, "{bad}");
        }
    }
}
