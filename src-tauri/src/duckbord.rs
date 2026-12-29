//! IPC commands of the «DuckBord» tab of the side panel, the switch that
//! gives the boards to the agents, and the links that open a card here.

use std::sync::{Arc, Mutex, OnceLock};

use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager, State};
use term_duckbord::card_link::{CardLink, Mailbox, SCHEME};
use term_duckbord::Boards;

use crate::agent_setup::{self, AgentReport};

/// Tells the window that DuckBord asked to work on a card (`duckbord_card`).
const CARD_EVENT: &str = "duckbord://card";

/// The conversations with DuckBord, kept open between calls.
#[derive(Default)]
pub struct DuckBord {
    boards: Arc<Boards>,
    /// The card DuckBord asked for, until the window takes it.
    waiting: Mutex<Option<CardLink>>,
}

impl DuckBord {
    #[cfg(windows)]
    pub fn boards(&self) -> Arc<Boards> {
        self.boards.clone()
    }

    fn keep(&self, card: CardLink) {
        *self
            .waiting
            .lock()
            .unwrap_or_else(|error| error.into_inner()) = Some(card);
    }
}

/// DuckBord asks to work on `card`: the window takes it with `duckbord_card`.
pub fn work_on(app: &AppHandle, card: CardLink) {
    app.state::<DuckBord>().keep(card);
    let _ = app.emit_to("main", CARD_EVENT, ());
}

/// Runs `work` where it may wait: for DuckBord to open, or for the user.
async fn apart<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

/// The boards, and the columns and cards of `board`. `null` when DuckBord is
/// closed and `start` does not say to open it (with no window). `ours` is the
/// board with the GitHub repository of `folder`.
#[tauri::command]
pub async fn duckbord_view(
    duckbord: State<'_, DuckBord>,
    board: Option<String>,
    web: bool,
    start: bool,
    folder: Option<String>,
) -> Result<Option<Value>, String> {
    let boards = duckbord.boards.clone();
    apart(move || {
        let repos = repositories(folder.as_deref());
        boards.view(board.as_deref(), web, start, &repos)
    })
    .await
}

/// The GitHub repositories of the project in `folder`.
fn repositories(folder: Option<&str>) -> Vec<String> {
    let home = duckbord_mcp::paths::home();
    folder.map_or_else(Vec::new, |folder| {
        term_context::github_repositories(folder.as_ref(), home.as_deref())
    })
}

/// Brings DuckBord to the front, the app or the page (`web`): at `board`, else
/// at the one with the GitHub repository of `folder`, else at its main screen.
#[tauri::command]
pub async fn duckbord_show(
    duckbord: State<'_, DuckBord>,
    board: Option<String>,
    web: bool,
    folder: Option<String>,
) -> Result<(), String> {
    let boards = duckbord.boards.clone();
    apart(move || {
        let repos = repositories(folder.as_deref());
        boards.show(board.as_deref(), web, &repos)
    })
    .await
}

/// A folder that has the GitHub repository of a board.
#[derive(serde::Serialize)]
pub struct FolderOfBoard {
    /// Its place in the list that was asked.
    folder: usize,
    /// The name of the board.
    name: String,
}

/// Which of `folders` has the GitHub repository of `board`, if only one does.
#[tauri::command]
pub async fn duckbord_folder_of(
    duckbord: State<'_, DuckBord>,
    board: String,
    web: bool,
    folders: Vec<String>,
) -> Result<Option<FolderOfBoard>, String> {
    let boards = duckbord.boards.clone();
    apart(move || {
        let repos: Vec<_> = folders.iter().map(|at| repositories(Some(at))).collect();
        Ok(boards
            .folder_of(&board, web, &repos)
            .map(|(folder, name)| FolderOfBoard { folder, name }))
    })
    .await
}

/// Gives the boards to the installed agents, in this terminal and in any
/// other, and the command `duckbord` to every terminal of the user; or takes
/// them back.
#[tauri::command]
pub async fn duckbord_agents_set(on: bool) -> Result<Vec<AgentReport>, String> {
    apart(move || {
        let program = duckbord_mcp::system::own_program().map_err(|error| error.to_string())?;
        if on && !program.is_file() {
            let program = program.display();
            return Err(term_lang::trf!("falta {program}", "{program} is missing"));
        }
        let mut reports = agent_setup::duckbord(on, &program.to_string_lossy())?;
        reports.extend(command_everywhere(on, &program));
        reports.extend(links_here(on));
        Ok(reports)
    })
    .await
}

/// `duckbord` in the terminals of other programs. A build that is not
/// installed leaves the user's PATH alone.
#[cfg(all(windows, not(debug_assertions)))]
fn command_everywhere(on: bool, program: &std::path::Path) -> Option<AgentReport> {
    let folder = program.parent()?;
    let note = match term_tools::set_on_user_path(folder, on) {
        Ok(false) => return None,
        Ok(true) => {
            tell_new_path();
            Ok(if on {
                term_lang::tr!(
                    "Funciona en cualquier terminal que abras desde ahora.",
                    "It works in any terminal you open from now on."
                )
            } else {
                term_lang::tr!(
                    "Ya no está en las demás terminales.",
                    "It is no longer in the other terminals."
                )
            })
        }
        Err(error) => Err(term_lang::trf!(
            "No se pudo cambiar el PATH: {error}",
            "Could not change the PATH: {error}"
        )),
    };
    Some(AgentReport {
        agent: term_lang::tr!("Comando duckbord", "The command duckbord").to_owned(),
        done: note.is_ok(),
        note: note.map_or_else(|error| error, str::to_owned),
    })
}

/// The button of DuckBord's cards: its links open this program. Only those of
/// an installed or trial build, like the PATH.
#[cfg(all(windows, not(debug_assertions)))]
fn links_here(on: bool) -> Option<AgentReport> {
    let set = std::env::current_exe()
        .and_then(|own| term_tools::set_link_program(SCHEME.trim_end_matches(':'), &own, on));
    let note = match set {
        Ok(false) => return None,
        Ok(true) if on => Ok(term_lang::tr!(
            "«Abrir en Terminal_Duck» ya funciona en las tarjetas.",
            "«Open in Terminal_Duck» now works on the cards."
        )),
        Ok(true) => Ok(term_lang::tr!(
            "«Abrir en Terminal_Duck» ya no abre esta terminal.",
            "«Open in Terminal_Duck» no longer opens this terminal."
        )),
        Err(error) => Err(term_lang::trf!(
            "No se pudo activar su botón: {error}",
            "Could not turn its button on: {error}"
        )),
    };
    Some(AgentReport {
        agent: term_lang::tr!("Tarjetas de DuckBord", "Cards of DuckBord").to_owned(),
        done: note.is_ok(),
        note: note.map_or_else(|error| error, str::to_owned),
    })
}

#[cfg(not(all(windows, not(debug_assertions))))]
fn links_here(_on: bool) -> Option<AgentReport> {
    None
}

#[cfg(not(all(windows, not(debug_assertions))))]
fn command_everywhere(_on: bool, _program: &std::path::Path) -> Option<AgentReport> {
    None
}

/// Tells the programs that are open that PATH changed, so a terminal opened
/// from the desktop already has it.
#[cfg(all(windows, not(debug_assertions)))]
fn tell_new_path() {
    use windows::core::w;
    use windows::Win32::Foundation::{LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE,
    };
    // SAFETY: the text is static and ends in zero; no answer is asked for.
    unsafe {
        SendMessageTimeoutW(
            HWND_BROADCAST,
            WM_SETTINGCHANGE,
            WPARAM(0),
            LPARAM(w!("Environment").as_ptr() as isize),
            SMTO_ABORTIFHUNG,
            500,
            None,
        );
    }
}

/// Whether the boards of the browser may be used.
#[tauri::command]
pub async fn duckbord_web() -> bool {
    apart(|| Ok(term_duckbord::web_allowed()))
        .await
        .unwrap_or(false)
}

/// Lets the terminal and the agents use the boards of the browser, once the
/// user says yes there; or stops it.
#[tauri::command]
pub async fn duckbord_web_set(on: bool) -> Result<(), String> {
    apart(move || term_duckbord::allow_web(on)).await
}

/// The card DuckBord asked to work on, once.
#[tauri::command]
pub fn duckbord_card(duckbord: State<'_, DuckBord>) -> Option<CardLink> {
    duckbord
        .waiting
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .take()
}

fn mailbox() -> Option<Mailbox> {
    Mailbox::open(&term_config::data_dir()?).ok()
}

/// The program was started to open `link`. Whether a window that was open
/// already took it, and this one is not needed.
pub fn delivered(link: &str) -> bool {
    let (Some(link), Some(mailbox)) = (CardLink::parse(link), mailbox()) else {
        return false;
    };
    let_come_to_front();
    // Not taken: it stays there, and the window about to open takes it.
    mailbox.hand_over(&link).unwrap_or(false)
}

/// The argument is one of these links, right or wrong.
pub fn is_link(argument: &str) -> bool {
    argument.starts_with(SCHEME)
}

/// Windows lets only the program the user just used put a window in front,
/// and that is this one, about to end: it passes the right on.
#[cfg(windows)]
fn let_come_to_front() {
    use windows::Win32::UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY};
    // SAFETY: a plain call; without the right, it only fails.
    let _ = unsafe { AllowSetForegroundWindow(ASFW_ANY) };
}

#[cfg(not(windows))]
fn let_come_to_front() {}

/// Looks for cards DuckBord asks for, now and while the app is open.
pub fn start(app: &AppHandle) {
    static WATCH: OnceLock<RecommendedWatcher> = OnceLock::new();
    let Some(mailbox) = mailbox() else { return };
    if let Some(link) = mailbox.take() {
        app.state::<DuckBord>().keep(link);
    }
    let folder = mailbox.folder().to_path_buf();
    let handle = app.clone();
    let watcher = notify::recommended_watcher(move |_| {
        if let Some(link) = mailbox.take() {
            if let Some(window) = handle.get_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            work_on(&handle, link);
        }
    });
    if let Ok(mut watcher) = watcher {
        if watcher.watch(&folder, RecursiveMode::NonRecursive).is_ok() {
            let _ = WATCH.set(watcher);
        }
    }
}
