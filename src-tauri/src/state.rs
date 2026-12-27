//! State shared by every IPC command.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Instant, SystemTime};
use term_lang::{tr, trf};

use tauri::{AppHandle, Emitter, Manager};
use term_config::{Config, ConfigWatcher, Session, Workspace};
use term_history::History;
use term_pty::PtySession;
use term_shell::ShellProfile;

use crate::diagnostics;

/// Event sent to the UI with the new configuration after a valid edit.
const CONFIG_CHANGED: &str = "config-changed";
/// Event sent to the UI with a message when the edited file has an error.
const CONFIG_ERROR: &str = "config-error";

/// Where the shell of a session is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Whereabouts {
    /// A folder of this machine.
    Local(PathBuf),
    /// A folder this side cannot open or look into: the shell runs inside
    /// WSL. Kept as the shell wrote it, only to show it.
    Elsewhere(String),
}

/// Where each session is, by session id. Shared with the threads that read
/// shell output: that is where a shell says it changed folder.
#[derive(Clone, Default)]
pub struct Places(Arc<Mutex<HashMap<u32, Whereabouts>>>);

impl Places {
    pub fn set(&self, id: u32, place: Whereabouts) {
        lock(&self.0).insert(id, place);
    }

    pub fn get(&self, id: u32) -> Option<Whereabouts> {
        lock(&self.0).get(&id).cloned()
    }

    pub fn forget(&self, id: u32) {
        lock(&self.0).remove(&id);
    }
}

/// An AI agent running in a terminal, as the window saw it start.
#[derive(Debug, Clone)]
pub struct AgentRun {
    /// Its program: `claude`, `codex`…
    pub program: String,
    /// Its conversation, once known (Claude Code).
    pub conversation: Option<String>,
    /// The folder its shell was in when it started: where the agent began.
    pub folder: Option<PathBuf>,
    /// When it started, a little early: its first file comes after.
    pub since: SystemTime,
}

pub struct AppState {
    sessions: Mutex<HashMap<u32, PtySession>>,
    pub places: Places,
    /// The AI agents running, by session id.
    agents: Mutex<HashMap<u32, AgentRun>>,
    session_path: Option<PathBuf>,
    /// The folders the terminals of the last run were in. A terminal of
    /// that run starts again in its own, as in a folder the user kept.
    last_folders: Mutex<Vec<String>>,
    next_session_id: AtomicU32,
    config: Mutex<Config>,
    config_path: Option<PathBuf>,
    /// Held only to keep the file watch alive.
    config_watcher: Mutex<Option<ConfigWatcher>>,
    workspace: Mutex<Workspace>,
    workspace_path: Option<PathBuf>,
    history: Mutex<History>,
    history_path: Option<PathBuf>,
    /// Detected once at start: installing a shell needs a restart to show up.
    pub shells: Vec<ShellProfile>,
    /// The Unix tools of Git for Windows, when this machine has them.
    pub unix_tools: Option<PathBuf>,
    /// No configuration file before this run: the app opens for the first
    /// time on this machine, not after an update.
    pub first_run: bool,
    /// Folder with the start-up files some shells need to mark their
    /// prompt. `None` when it could not be written: those shells then start
    /// as plain terminals.
    pub shell_support: Option<PathBuf>,
}

impl AppState {
    /// Reads the configuration and the saved projects, and detects shells.
    /// A broken file must not stop the terminal from opening, so each one
    /// falls back to its default.
    pub fn load() -> Self {
        // Earlier versions kept their data next to the program. It goes to
        // its own folder before anything reads it.
        if let Some(local) = term_config::local_dir() {
            if let Err(error) = term_config::tidy_data(&local) {
                diagnostics::warn(
                    "data",
                    "not_tidied",
                    trf!(
                        "Los datos de una versión anterior quedaron donde estaban: {error}",
                        "The data of an earlier version stayed where it was: {error}"
                    ),
                );
            }
        }
        let config_path = term_config::default_path();
        // Every version writes the file on its first start, so a missing one
        // is a new install.
        let first_run = config_path.as_deref().is_some_and(|path| !path.exists());
        let config = config_path
            .as_deref()
            .and_then(
                |path| match term_config::load_or_create(path, term_lang::current()) {
                    Ok(config) => Some(config),
                    Err(error) => {
                        diagnostics::error(
                            "config",
                            "unreadable",
                            trf!(
                                "Se usa la configuración de fábrica: {error}",
                                "The factory settings are used: {error}"
                            ),
                        );
                        None
                    }
                },
            )
            .unwrap_or_default();
        // From here on, the language the user picked, if any.
        crate::lang::follow(&config);

        let workspace_path = term_config::workspace_path();
        let workspace = workspace_path
            .as_deref()
            .and_then(|path| match Workspace::load(path) {
                Ok(workspace) => Some(workspace),
                Err(error) => {
                    diagnostics::error(
                        "workspace",
                        "unreadable",
                        trf!(
                            "Se empieza sin los proyectos guardados: {error}",
                            "Starting without the saved projects: {error}"
                        ),
                    );
                    None
                }
            })
            .unwrap_or_default();

        let history_path = term_history::history_path();
        let history = history_path
            .as_deref()
            .and_then(|path| match History::load(path) {
                Ok(history) => Some(history),
                Err(error) => {
                    diagnostics::warn(
                        "history",
                        "unreadable",
                        trf!(
                            "Se empieza sin el historial de comandos: {error}",
                            "Starting without the history of commands: {error}"
                        ),
                    );
                    None
                }
            })
            .unwrap_or_default();

        let detecting = Instant::now();
        let shells = term_shell::detect_shells();
        let names: Vec<&str> = shells.iter().map(|shell| shell.name.as_str()).collect();
        if shells.is_empty() {
            diagnostics::error(
                "shell",
                "none_found",
                tr!("No se encontró ningún shell.", "No shell was found."),
            );
        } else {
            diagnostics::info(
                "shell",
                "detected",
                trf!(
                    "{} en {} ms: {}",
                    "{} in {} ms: {}",
                    shells.len(),
                    detecting.elapsed().as_millis(),
                    names.join(", ")
                ),
            );
        }
        let shell_support = term_config::data_dir()
            .map(|folder| folder.join("shell"))
            .filter(|folder| match term_shell::install_support(folder) {
                Ok(()) => true,
                Err(error) => {
                    diagnostics::warn(
                        "shell",
                        "no_prompt_marks",
                        trf!(
                            "Algunos shells se abrirán sin marcas del prompt: {error}",
                            "Some shells will open without prompt marks: {error}"
                        ),
                    );
                    false
                }
            });

        Self {
            sessions: Mutex::default(),
            places: Places::default(),
            agents: Mutex::default(),
            session_path: term_config::session_path(),
            last_folders: Mutex::default(),
            next_session_id: AtomicU32::new(1),
            config: Mutex::new(config),
            config_path,
            config_watcher: Mutex::default(),
            workspace: Mutex::new(workspace),
            workspace_path,
            history: Mutex::new(history),
            history_path,
            unix_tools: term_shell::unix_tools_dir(&shells),
            shells,
            first_run,
            shell_support,
        }
    }

    pub fn sessions(&self) -> MutexGuard<'_, HashMap<u32, PtySession>> {
        lock(&self.sessions)
    }

    pub fn next_session_id(&self) -> u32 {
        self.next_session_id.fetch_add(1, Ordering::Relaxed)
    }

    pub fn config(&self) -> Config {
        lock(&self.config).clone()
    }

    pub fn config_path(&self) -> Option<&PathBuf> {
        self.config_path.as_ref()
    }

    pub fn workspace(&self) -> Workspace {
        lock(&self.workspace).clone()
    }

    /// Replaces the saved projects, in memory and on disk.
    pub fn set_workspace(&self, workspace: Workspace) -> Result<(), String> {
        if let Some(path) = &self.workspace_path {
            workspace.save(path).map_err(|error| error.to_string())?;
        }
        *lock(&self.workspace) = workspace;
        Ok(())
    }

    /// Folder a new terminal of `project` starts in, when it still exists.
    pub fn project_dir(&self, project: &str) -> Option<PathBuf> {
        lock(&self.workspace).project_dir(project)
    }

    /// Whether `path` is the folder the user kept for a saved terminal,
    /// or the one a terminal of the last run was in.
    pub fn is_terminal_folder(&self, path: &str) -> bool {
        lock(&self.workspace).is_terminal_folder(path)
            || lock(&self.last_folders).iter().any(|folder| folder == path)
    }

    /// The AI agents running, by session id.
    pub fn agents(&self) -> MutexGuard<'_, HashMap<u32, AgentRun>> {
        lock(&self.agents)
    }

    /// The session of the last run, if one was saved and can be read. Its
    /// folders become places a terminal may start in.
    pub fn last_session(&self) -> Option<Session> {
        let session = match Session::load(self.session_path.as_deref()?) {
            Ok(session) => session?,
            Err(error) => {
                diagnostics::warn(
                    "session",
                    "unreadable",
                    trf!(
                        "Se empieza sin la última sesión: {error}",
                        "Starting without the last session: {error}"
                    ),
                );
                return None;
            }
        };
        lock(&self.last_folders).extend(session.folders().map(str::to_owned));
        Some(session)
    }

    /// Writes what is open now, for the next run.
    pub fn save_session(&self, session: &Session) -> Result<(), String> {
        match &self.session_path {
            Some(path) => session.save(path).map_err(|error| error.to_string()),
            None => Ok(()),
        }
    }

    /// The remembered commands, oldest first.
    pub fn history(&self) -> Vec<String> {
        lock(&self.history).entries().to_vec()
    }

    /// Remembers a command the user ran, within the configured limit, and
    /// returns the list as it is now.
    pub fn record_command(&self, command: &str) -> Vec<String> {
        let limit = lock(&self.config).input.history_size as usize;
        let mut history = lock(&self.history);
        if history.record(command, limit) {
            self.save_history(&history);
        }
        history.entries().to_vec()
    }

    /// Suggestions are a convenience: a history that cannot be written must
    /// not get in the way of running a command.
    fn save_history(&self, history: &History) {
        if let Some(path) = &self.history_path {
            if let Err(error) = history.save(path) {
                diagnostics::error(
                    "history",
                    "not_saved",
                    trf!(
                        "El historial de comandos no se guardó: {error}",
                        "The history of commands was not saved: {error}"
                    ),
                );
            }
        }
    }
}

/// Starts forwarding configuration edits to the UI.
pub fn watch_config(app: &AppHandle) {
    let state = app.state::<AppState>();
    let Some(path) = state.config_path.as_deref() else {
        return;
    };

    let handle = app.clone();
    let watcher = term_config::watch(path, move |change| match change {
        Ok(config) => {
            diagnostics::set_level(&config);
            crate::lang::follow(&config);
            *lock(&handle.state::<AppState>().config) = config.clone();
            let _ = handle.emit(CONFIG_CHANGED, config);
        }
        // Keep the last good configuration and say what is wrong.
        Err(error) => {
            diagnostics::warn("config", "invalid", &error);
            let _ = handle.emit(CONFIG_ERROR, error.to_string());
        }
    });

    match watcher {
        Ok(watcher) => *lock(&state.config_watcher) = Some(watcher),
        // The terminal still works; edits just need a restart.
        Err(error) => diagnostics::warn(
            "config",
            "no_reload",
            trf!(
                "La configuración no se recargará al guardarla: {error}",
                "The settings will not reload when saved: {error}"
            ),
        ),
    }
}

/// A panic in another command must not take every later command down with it.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
