//! The DuckBord app of this computer. If it is closed, it is started with no
//! window; it closes by itself when nobody uses it.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use serde::Deserialize;
use serde_json::{json, Value};

use crate::handshake::{unhex, Key};
use crate::link::{Answer, Conversation, Kind, Lost, PROTOCOL};
use crate::{paths, system};

/// The longest a call takes: DuckBord may be waiting for the person.
pub const CALL: Duration = Duration::from_secs(170);
/// Time for DuckBord to open.
const START: Duration = Duration::from_secs(25);
/// Conversations kept for the next calls.
const KEPT: usize = 4;

pub const LOST: &str = "DuckBord closed in the middle, so the change may be done or not. Read the board before you try again.";
pub const LATE: &str = "DuckBord did not answer in time. The change may still happen: read the board before you try again.";

/// What DuckBord leaves in its folder for the programs of the same person.
#[derive(Deserialize)]
struct Door {
    duckbord: u64,
    address: String,
    key: String,
}

#[derive(Debug, Default)]
pub struct Desktop {
    kept: Mutex<Vec<Conversation>>,
    /// One start at a time; true when this DuckBord has no door for agents.
    starting: Mutex<bool>,
}

/// The address and the key of the open DuckBord, if there is one.
fn door(data: &Path) -> Result<Option<(PathBuf, Key)>, String> {
    let folder = data.join("agents");
    let Ok(text) = fs::read_to_string(folder.join("door.json")) else {
        return Ok(None);
    };
    let door: Door = serde_json::from_str(&text).map_err(|_| "DuckBord's door.json is damaged.")?;
    if door.duckbord != PROTOCOL {
        return Err("DuckBord and its MCP server have versions too far apart. Update both.".into());
    }
    let key = unhex(&door.key).ok_or("DuckBord's door.json is damaged.")?;
    if !is_local(&door.address, &folder) {
        return Err("DuckBord's door.json points outside of this computer.".into());
    }
    Ok(Some((door.address.into(), key)))
}

/// Only DuckBord's own pipes and sockets. Opening `\\server\pipe\…` would send
/// the person's Windows credentials to that server.
fn is_local(address: &str, folder: &Path) -> bool {
    let hex = |id: &str| !id.is_empty() && id.bytes().all(|c| c.is_ascii_hexdigit());
    if cfg!(windows) {
        address.strip_prefix(r"\\.\pipe\duckbord-").is_some_and(hex)
    } else {
        let path = Path::new(address);
        path.parent() == Some(folder)
            && path
                .file_name()
                .and_then(|name| name.to_str()?.strip_suffix(".sock"))
                .is_some_and(hex)
    }
}

#[cfg(windows)]
fn connect(address: &Path) -> io::Result<fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    /// The other end learns who this is, and cannot act as them.
    const SECURITY_IDENTIFICATION: u32 = 1 << 16;
    const ERROR_PIPE_BUSY: i32 = 231;
    let until = Instant::now() + Duration::from_secs(2);
    loop {
        let opened = fs::OpenOptions::new()
            .read(true)
            .write(true)
            .security_qos_flags(SECURITY_IDENTIFICATION)
            .open(address);
        match opened {
            Err(error)
                if error.raw_os_error() == Some(ERROR_PIPE_BUSY) && Instant::now() < until =>
            {
                thread::sleep(Duration::from_millis(10));
            }
            opened => return opened,
        }
    }
}

#[cfg(unix)]
fn connect(address: &Path) -> io::Result<std::os::unix::net::UnixStream> {
    std::os::unix::net::UnixStream::connect(address)
}

/// The installed DuckBord. The installer writes its folder where only an
/// administrator can, so no other program can take its place.
#[cfg(windows)]
fn program() -> Option<PathBuf> {
    /// Made by electron-builder from the id of the app, always the same.
    const KEY: &str = r"SOFTWARE\bf3d6084-c061-598f-b517-daa56668dbac";
    if paths::QA {
        let local = PathBuf::from(std::env::var_os("LOCALAPPDATA")?);
        return Some(local.join(r"DuckBord_QA\DuckBord QA.exe"));
    }
    let folder = windows_registry::LOCAL_MACHINE
        .open(KEY)
        .and_then(|key| key.get_string("InstallLocation"))
        .unwrap_or_else(|_| r"C:\Program Files (x86)\DuckBord".into());
    Some(PathBuf::from(folder).join("DuckBord.exe"))
}

#[cfg(target_os = "macos")]
fn program() -> Option<PathBuf> {
    Some("/Applications/DuckBord.app/Contents/MacOS/DuckBord".into())
}

#[cfg(all(unix, not(target_os = "macos")))]
fn program() -> Option<PathBuf> {
    Some("/opt/DuckBord/duckbord".into())
}

/// Starts DuckBord with no window.
fn start() -> Result<(), String> {
    let missing = "DuckBord is not installed on this computer. The person can get it from https://devkalpha.github.io/DuckBord/, or use DuckBord in the browser (place: \"web\").";
    // In tests: DuckBord from its repository, with data of its own.
    if let Some(electron) = paths::for_tests("DUCKBORD_ELECTRON") {
        let app = std::env::var("DUCKBORD_APP").map_err(|_| missing)?;
        let data = format!(
            "--user-data-dir={}",
            paths::duckbord().ok_or(missing)?.display()
        );
        return system::start(&electron, &[&app, &data, "--background"])
            .map_err(|error| error.to_string());
    }
    let program = program().filter(|path| path.is_file()).ok_or(missing)?;
    system::start(&program, &["--background"])
        .map_err(|error| format!("DuckBord could not be started: {error}"))
}

impl Desktop {
    /// Whether DuckBord is open and answers. Starts nothing.
    pub fn is_open(&self, agent: &str) -> bool {
        if !self
            .kept
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .is_empty()
        {
            return true;
        }
        let found = Self::already_open(agent);
        let open = found.is_some();
        self.kept
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .extend(found);
        open
    }

    /// One request of DuckBord's page, which Terminal_Duck draws in its window:
    /// `None` when DuckBord is closed. It is never started for this: the page
    /// asks all the time, and the person may have closed DuckBord on purpose.
    pub fn page(&self, agent: &str, request: &Value) -> Option<Answer> {
        loop {
            let kept = self.kept.lock().unwrap_or_else(|e| e.into_inner()).pop();
            let reused = kept.is_some();
            let mut conversation = kept.or_else(|| Self::already_open(agent))?;
            match conversation.call(Kind::Page, "page", request, CALL) {
                Ok(answer) => {
                    self.keep(conversation);
                    return Some(answer);
                }
                Err(Lost::NotSent) if reused => {}
                Err(Lost::NotSent | Lost::Unknown) => return None,
                Err(Lost::Late) => return Some(Answer::failed(LATE)),
            }
        }
    }

    /// A new conversation with DuckBord, if it is open.
    fn already_open(agent: &str) -> Option<Conversation> {
        let (address, key) = door(&paths::duckbord()?).ok()??;
        Conversation::start(connect(&address).ok()?, key, agent).ok()
    }

    /// Keeps a conversation for the next calls.
    fn keep(&self, conversation: Conversation) {
        let mut kept = self.kept.lock().unwrap_or_else(|e| e.into_inner());
        if kept.len() < KEPT {
            kept.push(conversation);
        }
    }

    /// A conversation with the open DuckBord, starting it if it is closed.
    fn conversation(&self, agent: &str) -> Result<Conversation, String> {
        let data = paths::duckbord().ok_or("This account has no data folder.")?;
        let open = || -> Result<Option<Conversation>, String> {
            // A DuckBord that crashed leaves its file behind: nobody answers.
            Ok(door(&data)?.and_then(|(address, key)| {
                Conversation::start(connect(&address).ok()?, key, agent).ok()
            }))
        };
        if let Some(found) = open()? {
            return Ok(found);
        }
        let mut without_door = self.starting.lock().unwrap_or_else(|e| e.into_inner());
        // Another call may have started it while this one waited.
        if let Some(found) = open()? {
            return Ok(found);
        }
        let old = "This DuckBord opens, but it does not know about AI agents yet. The person has to update it.";
        if *without_door {
            return Err(old.into());
        }
        start()?;
        let until = Instant::now() + START;
        while Instant::now() < until {
            thread::sleep(Duration::from_millis(40));
            if let Some(found) = open()? {
                return Ok(found);
            }
        }
        // Not again and again: each try could open one more window.
        *without_door = true;
        Err(old.into())
    }

    /// Asks DuckBord for one thing.
    pub fn call(&self, agent: &str, kind: Kind, name: &str, args: &Value) -> Answer {
        loop {
            let kept = self.kept.lock().unwrap_or_else(|e| e.into_inner()).pop();
            let reused = kept.is_some();
            let mut conversation = match kept.map_or_else(|| self.conversation(agent), Ok) {
                Ok(conversation) => conversation,
                Err(text) => return Answer::failed(text),
            };
            match conversation.call(kind, name, args, CALL) {
                Ok(answer) => {
                    self.keep(conversation);
                    return answer;
                }
                // One kept from before, and DuckBord closed since: once more.
                Err(Lost::NotSent) if reused => {}
                Err(Lost::NotSent | Lost::Unknown) => return Answer::failed(LOST),
                Err(Lost::Late) => return Answer::failed(LATE),
            }
        }
    }

    /// The catalog of the open DuckBord, when it is not the one called `hash`.
    pub fn other_catalog(&self, hash: &str) -> Option<String> {
        let mut kept = self.kept.lock().unwrap_or_else(|e| e.into_inner());
        let conversation = kept.last_mut()?;
        if conversation.catalog == hash {
            return None;
        }
        let answer = conversation
            .call(Kind::Own, "catalog", &json!({}), Duration::from_secs(5))
            .ok()?;
        Some(answer.data.as_str()?.to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_door_of_this_computer() {
        let folder = Path::new(if cfg!(windows) {
            r"C:\d\agents"
        } else {
            "/d/agents"
        });
        let good = if cfg!(windows) {
            r"\\.\pipe\duckbord-0a1b"
        } else {
            "/d/agents/0a1b.sock"
        };
        assert!(is_local(good, folder));
        for bad in [
            r"\\server\pipe\duckbord-0a1b",
            r"\\.\pipe\duckbord-",
            r"\\.\pipe\duckbord-0a\..\..\x",
            r"\\.\pipe\other",
            r"C:\file",
            "/d/agents/../x.sock",
            "/tmp/0a1b.sock",
            "",
        ] {
            assert!(!is_local(bad, folder), "{bad}");
        }
    }
}
