//! How an agent reaches the browser: a named pipe of Windows, with no
//! network port. Only this user can open it (its access list names nobody
//! else), no other machine can (remote clients are refused), and it exists
//! only while the browser for agents is on.
//!
//! The agent does not open the pipe itself: it starts the app as its MCP
//! server (`terminal-duck --browser-mcp`, see `relay.rs`), and that copy
//! finds the pipe of the app it runs under. On this side, the process that
//! connects is traced up to the shell of a terminal: that is the agent's
//! terminal. A process that is in none of them is refused.
//!
//! Two kinds of link use it: the browser's, and the one about the other
//! terminals (`terminal-duck --team-mcp`, see `team.rs`), which says so
//! in its first line.

use std::collections::HashMap;
use std::ffi::c_void;
use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Read, Write};
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::thread;
use std::time::Duration;
use term_lang::trf;

use serde_json::Value;
use tauri::{AppHandle, Manager};
use term_browser::mcp::{self, Conversation};
use windows::core::{HSTRING, PCWSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, LocalFree, ERROR_PIPE_CONNECTED, HANDLE, HLOCAL};
use windows::Win32::Security::Authorization::{
    ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1,
};
use windows::Win32::Security::{
    GetTokenInformation, TokenUser, PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES, TOKEN_QUERY,
    TOKEN_USER,
};
use windows::Win32::Storage::FileSystem::{FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_DUPLEX};
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, GetNamedPipeClientProcessId, GetNamedPipeServerProcessId,
    PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES,
    PIPE_WAIT,
};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

use crate::browser::{Browser, Hands};
use crate::relay;
use crate::state::AppState;

/// The longest message taken from an agent. MCP messages are small.
pub const MAX_LINE: u64 = 4 * 1024 * 1024;
/// How far up from a process its terminal is looked for.
const MAX_DEPTH: usize = 64;

/// The pipe of the app that runs as process `pid`.
fn pipe_name(pid: u32) -> String {
    format!(r"\\.\pipe\terminal-duck-browser-{pid}")
}

/// Whether the pipe is open, and the switch that closes it. Managed by Tauri.
#[derive(Default)]
pub struct Bridge {
    running: Mutex<Option<Arc<AtomicBool>>>,
}

/// Opens the pipe, if it is not open.
pub fn start(app: &AppHandle) -> Result<(), String> {
    let bridge = app.state::<Bridge>();
    let mut running = bridge
        .running
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    if running.is_some() {
        return Ok(());
    }
    let security = Security::for_this_user().map_err(|error| error.message())?;
    // The first instance is made here, so a name already taken is told.
    let first = instance(&security, true)?;
    let flag = Arc::new(AtomicBool::new(true));
    let app_handle = app.clone();
    let serving = flag.clone();
    thread::spawn(move || serve(app_handle, security, first, serving));
    *running = Some(flag);
    app.state::<Browser>().set_agents_on(true);
    Ok(())
}

/// Closes the pipe. Agents connected to it are told the browser is off.
pub fn stop(app: &AppHandle) {
    app.state::<Browser>().set_agents_on(false);
    let flag = app
        .state::<Bridge>()
        .running
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .take();
    if let Some(flag) = flag {
        flag.store(false, Ordering::SeqCst);
        // The server waits for a client: this one wakes it to see the switch.
        let _ = OpenOptions::new()
            .read(true)
            .write(true)
            .open(pipe_name(std::process::id()));
    }
}

/// The access list of the pipe: this user, and nobody else.
struct Security(PSECURITY_DESCRIPTOR);

// SAFETY: the descriptor is plain memory, read by the system only.
unsafe impl Send for Security {}

impl Security {
    fn for_this_user() -> windows::core::Result<Self> {
        let sid = user_sid()?;
        let sddl = HSTRING::from(format!("D:P(A;;GA;;;{sid})"));
        let mut descriptor = PSECURITY_DESCRIPTOR::default();
        // SAFETY: the string outlives the call; the descriptor it gives is
        // freed in `drop`.
        unsafe {
            ConvertStringSecurityDescriptorToSecurityDescriptorW(
                PCWSTR(sddl.as_ptr()),
                SDDL_REVISION_1,
                &mut descriptor,
                None,
            )?;
        }
        Ok(Self(descriptor))
    }

    fn attributes(&self) -> SECURITY_ATTRIBUTES {
        SECURITY_ATTRIBUTES {
            nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
            lpSecurityDescriptor: self.0 .0,
            bInheritHandle: false.into(),
        }
    }
}

impl Drop for Security {
    fn drop(&mut self) {
        // SAFETY: allocated by ConvertStringSecurityDescriptorToSecurityDescriptorW.
        unsafe {
            let _ = LocalFree(Some(HLOCAL(self.0 .0)));
        }
    }
}

/// The security id of the user this app runs as, as text.
pub fn user_sid() -> windows::core::Result<String> {
    // SAFETY: every handle and buffer here is checked and freed before
    // returning; the buffer is aligned for TOKEN_USER.
    unsafe {
        let mut token = HANDLE::default();
        OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token)?;
        let mut size = 0u32;
        let _ = GetTokenInformation(token, TokenUser, None, 0, &mut size);
        let mut buffer = vec![0u64; (size as usize).div_ceil(8)];
        let read = GetTokenInformation(
            token,
            TokenUser,
            Some(buffer.as_mut_ptr().cast::<c_void>()),
            size,
            &mut size,
        );
        let _ = CloseHandle(token);
        read?;
        let user = &*buffer.as_ptr().cast::<TOKEN_USER>();
        let mut text = PWSTR::null();
        ConvertSidToStringSidW(user.User.Sid, &mut text)?;
        let sid = text.to_string().unwrap_or_default();
        let _ = LocalFree(Some(HLOCAL(text.0.cast())));
        Ok(sid)
    }
}

/// A new instance of the pipe, waiting for a client.
fn instance(security: &Security, first: bool) -> Result<File, String> {
    let name = HSTRING::from(pipe_name(std::process::id()));
    let mut open_mode = PIPE_ACCESS_DUPLEX;
    if first {
        // Fails if anyone made a pipe of that name before: it is not ours.
        open_mode |= FILE_FLAG_FIRST_PIPE_INSTANCE;
    }
    let attributes = security.attributes();
    // SAFETY: the name and the attributes outlive the call.
    let handle = unsafe {
        CreateNamedPipeW(
            PCWSTR(name.as_ptr()),
            open_mode,
            PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS,
            PIPE_UNLIMITED_INSTANCES,
            64 * 1024,
            64 * 1024,
            0,
            Some(&attributes),
        )
    };
    if handle.is_invalid() {
        return Err(windows::core::Error::from_thread().message());
    }
    // SAFETY: a valid handle that nothing else owns.
    Ok(unsafe { File::from_raw_handle(handle.0) })
}

fn serve(app: AppHandle, security: Security, first: File, running: Arc<AtomicBool>) {
    static CONVERSATIONS: AtomicU64 = AtomicU64::new(1);
    let mut waiting = first;
    loop {
        // SAFETY: the handle belongs to `waiting`, alive for the call.
        let connected = unsafe { ConnectNamedPipe(HANDLE(waiting.as_raw_handle()), None) };
        let connected = match connected {
            Ok(()) => true,
            Err(error) => error.code() == ERROR_PIPE_CONNECTED.to_hresult(),
        };
        if !running.load(Ordering::SeqCst) {
            break;
        }
        let next = match instance(&security, false) {
            Ok(next) => next,
            Err(error) => {
                crate::diagnostics::error(
                    "browser",
                    "pipe_stopped",
                    trf!(
                        "El navegador para agentes dejó de escuchar: {error}",
                        "The browser for agents stopped listening: {error}"
                    ),
                );
                break;
            }
        };
        let client = std::mem::replace(&mut waiting, next);
        if connected {
            let app = app.clone();
            let conversation = CONVERSATIONS.fetch_add(1, Ordering::Relaxed);
            thread::spawn(move || talk(app, client, conversation));
        }
    }
}

/// One agent's conversation, one line in and one line out, until it hangs
/// up. A line that needs no answer gets an empty one: the other side waits
/// for exactly one line per line it sends.
fn talk(app: AppHandle, pipe: File, conversation: u64) {
    let mut client = 0u32;
    // SAFETY: the handle belongs to `pipe`, alive for the call.
    let _ = unsafe { GetNamedPipeClientProcessId(HANDLE(pipe.as_raw_handle()), &mut client) };
    let session = terminal_of(&app, client);
    let Ok(reader) = pipe.try_clone() else {
        return;
    };
    let mut reader = BufReader::new(reader);
    let mut writer = pipe;
    let Some(first) = read_line(&mut reader) else {
        return;
    };
    if first == term_team::HELLO {
        // Said back, so the link knows this app speaks about the terminals:
        // an older one would answer with an error.
        if send(
            &mut writer,
            Some(Value::String(term_team::HELLO.to_owned())),
        ) {
            team_talk(app, reader, writer, session);
        }
        return;
    }
    let mut talk = Conversation::default();
    let mut hands = Hands::new(app.clone(), conversation, session);
    let mut refuse =
        relay::Refuse("Only agents started in a terminal of Terminal_Duck can use its browser.");
    let mut line = Some(first);
    while let Some(text) = line {
        let answer = match serde_json::from_str::<Value>(&text) {
            _ if text.trim().is_empty() => None,
            Ok(message) if session.is_some() => talk.answer(&message, &mut hands),
            Ok(message) => talk.answer(&message, &mut refuse),
            Err(_) => Some(mcp::parse_error()),
        };
        if !send(&mut writer, answer) {
            break;
        }
        line = read_line(&mut reader);
    }
}

/// The conversation of an agent about the other terminals.
fn team_talk(app: AppHandle, mut reader: BufReader<File>, mut writer: File, session: Option<u32>) {
    let mut talk = term_team::Conversation::default();
    let mut hands = session.map(|session| crate::team::Hands::new(app, session));
    let mut refuse = TeamRefuse;
    while let Some(line) = read_line(&mut reader) {
        let answer = match serde_json::from_str::<Value>(&line) {
            _ if line.trim().is_empty() => None,
            Ok(message) => match hands.as_mut() {
                Some(hands) => talk.answer(&message, hands),
                None => talk.answer(&message, &mut refuse),
            },
            Err(_) => Some(term_team::parse_error()),
        };
        if !send(&mut writer, answer) {
            break;
        }
    }
}

/// The terminals for a process that is in none of them.
struct TeamRefuse;

impl term_team::Team for TeamRefuse {
    fn act(&mut self, _: term_team::Action) -> term_team::Reply {
        term_team::Reply::Failed(
            "Only agents started in a terminal of Terminal_Duck can work with its other terminals."
                .to_owned(),
        )
    }
}

/// Writes `answer` as one line, an empty one when there is none. `false`
/// when the other side is gone.
fn send(writer: &mut File, answer: Option<Value>) -> bool {
    let mut out = answer.map(|answer| answer.to_string()).unwrap_or_default();
    out.push('\n');
    writer
        .write_all(out.as_bytes())
        .and_then(|()| writer.flush())
        .is_ok()
}

/// The next line, without its end. `None` when the other side hung up or
/// sent a line too long to be a message.
pub fn read_line(reader: &mut impl BufRead) -> Option<String> {
    let mut bytes = Vec::new();
    let read = reader.take(MAX_LINE).read_until(b'\n', &mut bytes).ok()?;
    if read == 0 || (bytes.last() != Some(&b'\n') && read as u64 >= MAX_LINE) {
        return None;
    }
    while matches!(bytes.last(), Some(b'\n' | b'\r')) {
        bytes.pop();
    }
    Some(String::from_utf8_lossy(&bytes).into_owned())
}

/// The terminal whose shell `pid` runs under, if any.
pub fn terminal_of(app: &AppHandle, pid: u32) -> Option<u32> {
    let shells: HashMap<u32, u32> = app
        .state::<AppState>()
        .sessions()
        .iter()
        .filter_map(|(id, session)| Some((session.process_id()?, *id)))
        .collect();
    ancestry(pid)
        .into_iter()
        .find_map(|pid| shells.get(&pid).copied())
}

/// `pid` and the processes above it, nearest first.
fn ancestry(pid: u32) -> Vec<u32> {
    let parents = parents();
    let mut line = vec![pid];
    let mut current = pid;
    while line.len() < MAX_DEPTH {
        match parents.get(&current) {
            Some(&parent) if parent != 0 && !line.contains(&parent) => {
                line.push(parent);
                current = parent;
            }
            _ => break,
        }
    }
    line
}

/// Every running process and the one that started it.
fn parents() -> HashMap<u32, u32> {
    let mut parents = HashMap::new();
    // SAFETY: the snapshot handle is closed before returning; the entry
    // says its own size, as the system asks.
    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return parents;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                parents.insert(entry.th32ProcessID, entry.th32ParentProcessID);
                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snapshot);
    }
    parents
}

/// The pipe of the app this process runs under, when that app has the
/// browser for agents on. For the copy of the app an agent starts.
pub fn connect() -> Option<File> {
    for pid in ancestry(std::process::id()).into_iter().skip(1) {
        let name = pipe_name(pid);
        for _ in 0..20 {
            match OpenOptions::new().read(true).write(true).open(&name) {
                Ok(pipe) => {
                    let mut server = 0u32;
                    // SAFETY: the handle belongs to `pipe`, alive for the call.
                    let _ = unsafe {
                        GetNamedPipeServerProcessId(HANDLE(pipe.as_raw_handle()), &mut server)
                    };
                    // Made by that very app, not by another program that
                    // took its name.
                    if server == pid {
                        return Some(pipe);
                    }
                    break;
                }
                // Every instance busy: the next one is a moment away.
                Err(error) if error.raw_os_error() == Some(231) => {
                    thread::sleep(Duration::from_millis(50));
                }
                Err(_) => break,
            }
        }
    }
    None
}
