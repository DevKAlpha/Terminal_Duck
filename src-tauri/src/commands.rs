//! IPC commands the UI can call. Each one is a thin call into a core crate.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Instant;

use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, InvokeResponseBody, Response};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use term_config::{Config, OfferedTemplate, Workspace};
use term_context::GitBranch;
use term_paste::Clip;
use term_pty::{PtySession, SpawnOptions};
use term_shell::{CwdScanner, Os, ShellProfile};
use term_tools::{AgentStatus, Need, SshStatus, ToolStatus};

use crate::diagnostics;
use crate::state::{AppState, Whereabouts};

/// Image types the background accepts. The file is handed to the web view,
/// so only formats it draws as plain pictures are allowed.
const IMAGE_EXTENSIONS: [&str; 5] = ["png", "jpg", "jpeg", "webp", "gif"];
/// Larger pictures cost memory in every tab for no visible gain.
const MAX_IMAGE_BYTES: u64 = 25 * 1024 * 1024;

/// Shells the user can open, best default first.
#[tauri::command]
pub fn list_shells(state: State<'_, AppState>) -> Vec<ShellProfile> {
    state.shells.clone()
}

/// Developer tools and whether each one is installed. Checked on every call,
/// because the user may have just installed one.
#[tauri::command]
pub fn list_tools() -> Vec<ToolStatus> {
    term_tools::detect()
}

/// Known AI agents and whether each one is installed. Checked on every call.
#[tauri::command]
pub fn list_agents() -> Vec<AgentStatus> {
    term_tools::detect_agents()
}

/// Whether `ssh` is installed and the machines named in the user's SSH
/// configuration, for the "remote control" menu. Only names are read, never
/// keys. Checked on every call: the user may have just edited the file.
#[tauri::command]
pub fn ssh_status() -> SshStatus {
    let config = dirs::home_dir().map(|home| home.join(".ssh").join("config"));
    term_tools::ssh_status(config.as_deref())
}

/// The programs a tab of the shell `shell_id` can run, as the user types
/// them. `None` when this side cannot know: WSL keeps its programs inside
/// Linux. Runs off the main thread, because it reads every folder on PATH.
#[tauri::command(async)]
pub fn list_programs(state: State<'_, AppState>, shell_id: String) -> Option<Vec<String>> {
    let shell = state.shells.iter().find(|shell| shell.id == shell_id)?;
    if shell.id == "wsl" {
        return None;
    }
    let mut path = search_path(&state, shell)
        .or_else(|| std::env::var_os("PATH"))
        .unwrap_or_default();
    // Git Bash adds its own tools to PATH when it starts.
    if shell.id == "git-bash" {
        path = with_folder(path, state.unix_tools.as_deref());
    }
    Some(term_tools::programs_on(&path))
}

/// The PATH a tab of `shell` starts with, or `None` to inherit the one of
/// this process.
fn search_path(state: &AppState, shell: &ShellProfile) -> Option<OsString> {
    // A tool installed after the app started must work in the next tab. The
    // app's own folder goes last: `duckbord` is there.
    let fresh = term_tools::fresh_path()
        .or_else(|| std::env::var_os("PATH"))
        .map(|path| with_folder(path, own_folder().as_deref()));
    // Linux commands in the shells of Windows: the Unix tools of Git go
    // last, so they never take the place of a Windows program.
    let tools = state
        .unix_tools
        .as_deref()
        .filter(|_| term_shell::is_windows_native(&shell.id) && state.config().linux_commands);
    match tools {
        Some(_) => {
            let base = fresh
                .or_else(|| std::env::var_os("PATH"))
                .unwrap_or_default();
            Some(with_folder(base, tools))
        }
        None => fresh,
    }
}

/// The folder this program is in.
fn own_folder() -> Option<PathBuf> {
    Some(std::env::current_exe().ok()?.parent()?.to_path_buf())
}

/// `path` followed by `folder`, when there is one and it is not there yet.
fn with_folder(path: OsString, folder: Option<&Path>) -> OsString {
    let Some(folder) = folder else {
        return path;
    };
    let mut folders: Vec<_> = std::env::split_paths(&path).collect();
    if folders.iter().any(|existing| existing == folder) {
        return path;
    }
    folders.push(folder.to_path_buf());
    // Joining fails only for a folder name that cannot be on PATH at all.
    std::env::join_paths(folders).unwrap_or(path)
}

#[tauri::command]
pub fn get_config(state: State<'_, AppState>) -> Config {
    state.config()
}

/// Makes `code` (`es` or `en`) the language of the app. The native side
/// speaks it at once; the file gets `language`, and a file that is still
/// the one the app wrote comes back with its comments in that language.
#[tauri::command]
pub fn set_language(state: State<'_, AppState>, code: String) -> Result<(), String> {
    let lang =
        term_config::Lang::parse(&code).ok_or_else(|| format!("unknown language: {code}"))?;
    term_lang::set(lang);
    edit_config(&state, |text| term_config::set_language(text, lang))
}

/// The language of the system, `es` or `en`: the one the app speaks until
/// the user picks one, and the one its question offers first.
#[tauri::command]
pub fn system_language() -> &'static str {
    crate::lang::system().code()
}

/// Whether the app opens for the first time on this machine, rather than
/// after an update: the window tells what is new only after an update.
#[tauri::command]
pub fn first_run(state: State<'_, AppState>) -> bool {
    state.first_run
}

/// The ready-made looks the user can apply, each with what it looks like.
#[tauri::command]
pub fn list_templates() -> Vec<OfferedTemplate> {
    term_config::offered_templates()
}

/// Gives the configuration file the look of template `id`.
///
/// The file is the user's, so the one being replaced is first copied next
/// to it as `config.backup.toml`. Only the tables a template owns change.
/// The watcher on the file then applies the new look, as after any edit.
#[tauri::command]
pub fn apply_template(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let path = state
        .config_path()
        .ok_or("this system has no configuration folder")?;
    // A file that was deleted meanwhile starts again from the default one.
    let current = std::fs::read_to_string(path)
        .unwrap_or_else(|_| term_config::default_toml(term_lang::current()).to_owned());
    let applied = term_config::apply_template(&current, &id).map_err(|error| error.to_string())?;
    std::fs::write(path.with_file_name("config.backup.toml"), &current)
        .and_then(|()| std::fs::write(path, applied))
        .map_err(|error| format!("could not write the configuration file: {error}"))
}

/// Changes the configuration file with `change`, as an edit by hand would:
/// the watch reads it again and the window gets the new configuration.
fn edit_config(state: &AppState, change: impl FnOnce(&str) -> String) -> Result<(), String> {
    let path = state
        .config_path()
        .ok_or("this system has no configuration folder")?;
    // A file that was deleted meanwhile starts again from the default one.
    let current = std::fs::read_to_string(path)
        .unwrap_or_else(|_| term_config::default_toml(term_lang::current()).to_owned());
    std::fs::write(path, change(&current))
        .map_err(|error| format!("could not write the configuration file: {error}"))
}

/// Makes `path` the folder the terminals outside projects start in, or
/// gives them back the home folder with `None`. Only a folder that exists
/// can be chosen.
#[tauri::command]
pub fn set_start_folder(state: State<'_, AppState>, path: Option<String>) -> Result<(), String> {
    if let Some(path) = &path {
        if !Path::new(path).is_dir() {
            return Err(format!("not a folder: {path}"));
        }
    }
    let value = path.as_deref().map(term_config::toml_string);
    edit_config(&state, |text| {
        term_config::set_top_value(text, "start_folder", value.as_deref())
    })
}

/// Makes the shell `id` the one new tabs open with. Only a shell found on
/// this machine can be chosen.
#[tauri::command]
pub fn set_default_shell(state: State<'_, AppState>, id: String) -> Result<(), String> {
    if !state.shells.iter().any(|shell| shell.id == id) {
        return Err(format!("unknown shell: {id}"));
    }
    edit_config(&state, |text| {
        term_config::set_top_value(text, "default_shell", Some(&term_config::toml_string(&id)))
    })
}

/// Whether the terminal offers to prepare the autopilot's rules while the
/// user plans with an agent (`[autopilot] suggest_on_plan`).
#[tauri::command]
pub fn set_plan_suggestion(state: State<'_, AppState>, on: bool) -> Result<(), String> {
    let value = if on { "true" } else { "false" };
    edit_config(&state, |text| {
        term_config::set_table_value(text, "autopilot", "suggest_on_plan", Some(value))
    })
}

/// Sets the keys of the shortcut `action`, or gives it back its default
/// keys when `keys` is `None`. The window checks the keys and the action;
/// here they only have to be safe to write.
#[tauri::command]
pub fn set_shortcut(
    state: State<'_, AppState>,
    action: String,
    keys: Option<String>,
) -> Result<(), String> {
    let plain_action = !action.is_empty()
        && action.len() <= 40
        && action
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    if !plain_action {
        return Err(format!("unknown action: {action}"));
    }
    if let Some(keys) = &keys {
        if keys.is_empty() || keys.chars().count() > 40 || keys.chars().any(char::is_control) {
            return Err("not a key combination".into());
        }
    }
    let value = keys.as_deref().map(term_config::toml_string);
    edit_config(&state, |text| {
        term_config::set_table_value(text, "shortcuts", &action, value.as_deref())
    })
}

/// What a paste puts into the terminal.
#[derive(Serialize)]
pub struct Pasted {
    /// Text on the clipboard, pasted as it is.
    text: Option<String>,
    /// Files on the clipboard, or the file a picture was just saved to.
    paths: Vec<String>,
    /// Whether the clipboard held a picture, now saved to the file in `paths`.
    picture: bool,
}

/// Pictures pasted more than this long ago are deleted at start.
const PASTED_PICTURES_KEPT: std::time::Duration = std::time::Duration::from_secs(7 * 24 * 3600);

/// Folder where pictures pasted from the clipboard are saved. It stays on
/// this machine: a screenshot can show anything.
fn pasted_folder() -> Option<std::path::PathBuf> {
    Some(term_config::data_dir()?.join("pasted"))
}

/// Deletes the pasted pictures that are old. Called once at start.
pub fn sweep_pasted_pictures() {
    if let Some(folder) = pasted_folder() {
        term_paste::sweep(&folder, PASTED_PICTURES_KEPT);
    }
}

/// Reads the clipboard for a paste. Text comes back as text. Files come
/// back as their paths, and a picture is saved to a file first: a terminal
/// only takes characters, and programs take files by path. The saved file
/// is also what the thumbnail of the paste is drawn from, even when an AI
/// agent takes the picture from the clipboard by itself.
#[tauri::command(async)]
pub fn clipboard_paste() -> Result<Pasted, String> {
    let as_text = |path: std::path::PathBuf| path.to_string_lossy().into_owned();
    let clip = term_paste::read_clipboard()?;
    let screenshot = matches!(clip, Clip::Screenshot(_));
    Ok(match clip {
        Clip::Text(text) => Pasted {
            text: Some(text),
            paths: Vec::new(),
            picture: false,
        },
        Clip::Files(files) => Pasted {
            text: None,
            paths: files.into_iter().map(as_text).collect(),
            picture: false,
        },
        Clip::Picture(picture) | Clip::Screenshot(picture) => {
            let folder = pasted_folder().ok_or("this system has no folder for application data")?;
            let name = if screenshot {
                // Named for what it is, so it reads well as a path and in
                // the thumbnail of the paste.
                term_paste::next_screenshot_name(&folder)
            } else {
                let moment = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|since| since.as_millis())
                    .unwrap_or_default();
                format!("imagen-{moment}")
            };
            let path = term_paste::save_picture(&folder, &picture, &name)
                .map_err(|error| format!("the picture could not be saved: {error}"))?;
            Pasted {
                text: None,
                paths: vec![as_text(path)],
                picture: true,
            }
        }
        Clip::Empty => Pasted {
            text: None,
            paths: Vec::new(),
            picture: false,
        },
    })
}

/// Opens the configuration file in the user's editor. Customising the
/// terminal should not start with a hunt for a hidden folder.
#[tauri::command]
pub fn open_config_file(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let path = state
        .config_path()
        .ok_or("this system has no configuration folder")?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

/// The background picture named in the configuration, as raw bytes.
///
/// The UI never sends a path: it can only get the one file the user chose
/// in their own configuration.
#[tauri::command]
pub async fn read_background(state: State<'_, AppState>) -> Result<Response, String> {
    let image = state.config().background.image;
    let path = Path::new(&image);
    let extension = path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(str::to_ascii_lowercase)
        .unwrap_or_default();
    if !IMAGE_EXTENSIONS.contains(&extension.as_str()) {
        return Err(format!(
            "the background must be a PNG, JPG, WebP or GIF file: {image}"
        ));
    }
    let size = std::fs::metadata(path)
        .map_err(|error| format!("could not open the background image {image}: {error}"))?
        .len();
    if size > MAX_IMAGE_BYTES {
        return Err(format!(
            "the background image is larger than 25 MB: {image}"
        ));
    }
    std::fs::read(path)
        .map(Response::new)
        .map_err(|error| format!("could not read the background image {image}: {error}"))
}

/// The saved projects and their terminals.
#[tauri::command]
pub fn load_workspace(state: State<'_, AppState>) -> Workspace {
    state.workspace()
}

#[tauri::command]
pub fn save_workspace(state: State<'_, AppState>, workspace: Workspace) -> Result<(), String> {
    state.set_workspace(workspace)
}

/// Lets the user choose the folder of a new project. Returns `None` when
/// they cancel. The dialog belongs to the system, not to the web view.
#[tauri::command]
pub async fn pick_folder(app: AppHandle) -> Option<String> {
    let folder = app.dialog().file().blocking_pick_folder()?;
    let path = folder.into_path().ok()?;
    Some(path.to_string_lossy().into_owned())
}

/// The commands the user ran before, oldest first.
#[tauri::command]
pub fn history_list(state: State<'_, AppState>) -> Vec<String> {
    state.history()
}

/// Remembers a command the user just ran and returns the list as it is now.
/// What is worth remembering is decided by `term-history`, not by the UI.
#[tauri::command]
pub fn history_add(state: State<'_, AppState>, command: String) -> Vec<String> {
    state.record_command(&command)
}

/// What is known of the next version, and how its download goes.
#[tauri::command]
pub fn update_status(updates: State<'_, crate::updates::Updates>) -> crate::updates::UpdateStatus {
    updates.status()
}

/// Looks for new versions now, because the user asked: also when the
/// configuration says not to look for them. Ends when everything is known.
#[tauri::command]
pub async fn update_look(app: AppHandle) -> Result<(), String> {
    // A thread that may wait: the network, and the program of the browser.
    tauri::async_runtime::spawn_blocking(move || crate::updates::look(&app))
        .await
        .map_err(|error| error.to_string())
}

/// Whether the app looks for new versions by itself (`[updates] check`).
#[tauri::command]
pub fn set_update_check(state: State<'_, AppState>, on: bool) -> Result<(), String> {
    let value = if on { "true" } else { "false" };
    edit_config(&state, |text| {
        term_config::set_table_value(text, "updates", "check", Some(value))
    })
}

/// Installs the waiting version now and starts it again. Asked for by the
/// user only: every terminal closes.
#[tauri::command]
pub fn update_install_now(app: AppHandle) -> Result<(), String> {
    crate::updates::install_now(&app)
}

/// Where a new terminal starts: a `folder` the user kept for it on closing
/// the app, else the folder the shell of the session `beside` is in, for one
/// an agent opens, else the start folder of `project_id`, else (outside projects)
/// the `start_folder` of the configuration, else the home folder. A
/// terminal of a set starts where those of the set's project do. A
/// terminal of a project never starts in the home folder (see `start_folder`).
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartIn {
    project_id: Option<String>,
    folder: Option<String>,
    beside: Option<u32>,
}

/// The folder for a terminal that opens beside the one that is in `place`:
/// the same one, when it is a folder of this machine that is still there. A
/// shell inside WSL is in a folder that only it can name.
fn folder_beside(place: Option<Whereabouts>) -> Option<PathBuf> {
    match place {
        Some(Whereabouts::Local(folder)) if folder.is_dir() => Some(folder),
        _ => None,
    }
}

/// The folder a new terminal starts in: `kept` when there is one; for a
/// terminal of a project (`project` is `Some`), the folder of the project,
/// which `None` inside says is gone; outside projects, the start folder the
/// user chose, else `home`.
///
/// A terminal of a project whose folder is gone does not start: in the home
/// folder it would look like the project, and the file manager would open
/// the home folder as the folder of the project.
fn start_folder(
    kept: Option<PathBuf>,
    project: Option<Option<PathBuf>>,
    chosen: impl FnOnce() -> Option<PathBuf>,
    home: impl FnOnce() -> Option<PathBuf>,
) -> Result<Option<PathBuf>, String> {
    if kept.is_some() {
        return Ok(kept);
    }
    match project {
        Some(Some(folder)) => Ok(Some(folder)),
        Some(None) => Err("the folder of the project no longer exists".to_owned()),
        None => Ok(chosen().or_else(home)),
    }
}

/// The variable that keeps Claude Code in its classic view, when the user
/// wants it (`classic`) and has not chosen a view with a variable of their
/// own (`is_set`). The classic view leaves the conversation in the history
/// of the terminal; the full-screen one draws on a screen of its own, which
/// the bar of the terminal cannot scroll.
fn claude_view(classic: bool, is_set: &dyn Fn(&str) -> bool) -> Option<(String, String)> {
    let chosen = [
        "CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN",
        "CLAUDE_CODE_NO_FLICKER",
    ]
    .into_iter()
    .any(is_set);
    (classic && !chosen).then(|| {
        (
            "CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN".to_owned(),
            "1".to_owned(),
        )
    })
}

/// Starts a shell and returns the id of its session.
///
/// Output goes through `on_data` as raw bytes: JSON would cost a copy and an
/// encode per chunk, and chunks can end in the middle of a character.
#[tauri::command]
pub fn pty_spawn(
    state: State<'_, AppState>,
    shell_id: String,
    start_in: StartIn,
    cols: u16,
    rows: u16,
    on_data: Channel<InvokeResponseBody>,
    on_exit: Channel<Option<u32>>,
) -> Result<u32, String> {
    // The UI sends ids, and paths only of folders the user chose: it must
    // not be able to run anything that was not detected on this machine, nor
    // start it anywhere but in a folder the user registered as a project,
    // chose as the start folder, or kept for a saved terminal, or where
    // another terminal is, which this side knows by its session.
    let shell = state
        .shells
        .iter()
        .find(|shell| shell.id == shell_id)
        .ok_or_else(|| format!("unknown shell: {shell_id}"))?;
    let StartIn {
        project_id,
        folder,
        beside,
    } = start_in;
    let kept = match folder {
        Some(folder) if !state.is_terminal_folder(&folder) => {
            return Err(format!("the folder was not kept for a terminal: {folder}"));
        }
        // A kept folder that is gone: the terminal starts where the others do.
        Some(folder) => Some(PathBuf::from(folder)).filter(|folder| folder.is_dir()),
        None => folder_beside(beside.and_then(|session| state.places.get(session))),
    };
    let cwd = start_folder(
        kept,
        project_id.map(|project| state.project_dir(&project)),
        || {
            state
                .config()
                .start_folder
                .map(PathBuf::from)
                .filter(|folder| folder.is_dir())
        },
        dirs::home_dir,
    )?;

    // The shell marks its prompt, so the terminal knows which text is the
    // command being typed. Suggestions and editing by selection rest on it.
    let marks = term_shell::prompt_marks(
        &shell.id,
        &|key| std::env::var(key).ok(),
        state.shell_support.as_deref(),
    );
    let mut args = shell.args.clone();
    args.extend(marks.args);
    let mut env = marks.env;
    // Programs that can mark their links (OSC 8) only do it when the
    // terminal says it shows them; Claude Code and many other Node.js
    // programs read this variable. A marked link opens with a click even
    // when it wraps onto the next row. A value the user set is kept.
    if std::env::var_os("FORCE_HYPERLINK").is_none() {
        env.push(("FORCE_HYPERLINK".to_owned(), "1".to_owned()));
    }
    env.extend(claude_view(
        state.config().claude_code.classic_view,
        &|key| std::env::var_os(key).is_some(),
    ));
    if let Some(path) = search_path(&state, shell) {
        env.push(("PATH".to_owned(), path.to_string_lossy().into_owned()));
    }

    let id = state.next_session_id();
    let inside_wsl = shell.id == "wsl";
    // Until the shell says otherwise, it is where it was started. A shell
    // inside WSL starts in a folder of Linux that only it can name.
    if let (Some(folder), false) = (&cwd, inside_wsl) {
        state.places.set(id, Whereabouts::Local(folder.clone()));
    }
    let places = state.places.clone();
    let shell_id = shell.id.clone();
    // Git Bash names its own folders from the folder Git is installed in.
    let git_root = state
        .unix_tools
        .as_deref()
        .and_then(|tools| tools.parent()?.parent())
        .map(Path::to_path_buf);
    let mut scanner = CwdScanner::default();

    let shell_name = shell.name.clone();
    diagnostics::terminal_opening(id, &shell_name);
    let options = SpawnOptions {
        program: shell.program.clone(),
        args,
        cwd,
        env,
        cols,
        rows,
    };
    let spawn_started = Instant::now();
    let spawned = PtySession::spawn(
        options,
        move |bytes| {
            // With each prompt the shell says which folder it is in. That
            // is program output: only a folder that exists on this machine
            // is believed.
            if let Some(reported) = scanner.feed(bytes) {
                let place = if inside_wsl {
                    Some(Whereabouts::Elsewhere(reported))
                } else {
                    term_shell::local_folder(
                        &shell_id,
                        &reported,
                        Os::current(),
                        git_root.as_deref(),
                    )
                    .filter(|folder| folder.is_dir())
                    .map(Whereabouts::Local)
                };
                if let Some(place) = place {
                    places.set(id, place);
                }
            }
            // Fails only when the tab is already gone.
            let _ = on_data.send(InvokeResponseBody::Raw(bytes.to_vec()));
        },
        move |code| {
            diagnostics::terminal_exited(id, code);
            let _ = on_exit.send(code);
        },
    );
    let failure = spawned.as_ref().err().map(ToString::to_string);
    diagnostics::terminal_opened(id, &shell_name, spawn_started.elapsed(), failure.as_deref());
    let session = match spawned {
        Ok(session) => session,
        Err(error) => {
            state.places.forget(id);
            return Err(error.to_string());
        }
    };

    state.sessions().insert(id, session);
    Ok(id)
}

/// Where a terminal is, for the bar under it.
#[derive(Serialize)]
pub struct Place {
    /// The folder, written in full.
    path: String,
    /// The same folder made short for display: the home folder is `~`.
    label: String,
    /// Branch of the Git repository the folder belongs to, if any.
    branch: Option<GitBranch>,
    /// Whether `open_folder` can show this folder in the file manager.
    can_open: bool,
    /// The tools the project around the folder calls for, read from the
    /// names of its files (`Cargo.toml` asks for Rust).
    needs: Vec<Need>,
}

/// The folder the shell of session `id` is in and its Git branch. `None`
/// when nothing is known. Asked after every command, so it reads a few small
/// files and starts no process. Off the main thread: a folder can be on a
/// slow disk.
#[tauri::command(async)]
pub fn session_place(state: State<'_, AppState>, id: u32) -> Option<Place> {
    Some(match crate::session::working_place(&state, id)? {
        Whereabouts::Local(folder) => Place {
            path: folder.to_string_lossy().into_owned(),
            label: term_context::short_label(&folder, dirs::home_dir().as_deref()),
            branch: term_context::git_branch(&folder),
            can_open: true,
            needs: term_tools::project_needs(&folder, dirs::home_dir().as_deref()),
        },
        Whereabouts::Elsewhere(path) => Place {
            label: path.clone(),
            path,
            branch: None,
            can_open: false,
            // Inside WSL or on another machine: an install from here would
            // not reach it.
            needs: Vec::new(),
        },
    })
}

/// Shows the folder of session `id` in the file manager of the system:
/// where its AI agent works when one says so, else where its shell is.
///
/// The UI sends the id of a session, never a path: it can only open the
/// folder a terminal is in.
#[tauri::command(async)]
pub fn open_folder(app: AppHandle, state: State<'_, AppState>, id: u32) -> Result<(), String> {
    let Some(Whereabouts::Local(folder)) = crate::session::working_place(&state, id) else {
        return Err("this terminal is not in a folder of this machine".to_owned());
    };
    // Opening a path that is a program would run it. Only folders are opened.
    if !folder.is_dir() {
        return Err(format!(
            "the folder no longer exists: {}",
            folder.to_string_lossy()
        ));
    }
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

/// Longer than any real path. Text beyond this is not looked at.
const MAX_LINK_CHARS: usize = 1024;
/// How many pieces of one line are checked. A line has a handful of paths.
const MAX_LINKS_PER_LINE: usize = 32;

/// The file or folder that text printed in the terminal of session `id`
/// names, if it is a local path that exists. The text is program output:
/// `local_path` refuses everything that is not plainly on this machine.
fn printed_path(
    state: &AppState,
    id: u32,
    shell_id: &str,
    written: &str,
) -> Option<std::path::PathBuf> {
    if written.len() > MAX_LINK_CHARS {
        return None;
    }
    // A relative path is relative to where the shell is.
    let folder = match state.places.get(id) {
        Some(Whereabouts::Local(folder)) => Some(folder),
        _ => None,
    };
    let git_root = state
        .unix_tools
        .as_deref()
        .and_then(|tools| tools.parent()?.parent());
    term_shell::local_path(
        shell_id,
        written,
        Os::current(),
        git_root,
        folder.as_deref(),
        dirs::home_dir().as_deref(),
    )
    .filter(|path| path.exists())
}

/// Which of `texts`, pieces of a line printed in a terminal, are paths that
/// exist. The UI underlines only those: most words that look like a path
/// (`v1.2`, `and/or`) are not one. Off the main thread: it touches the disk.
#[tauri::command(async)]
pub fn paths_exist(
    state: State<'_, AppState>,
    id: u32,
    shell_id: String,
    texts: Vec<String>,
) -> Vec<bool> {
    texts
        .iter()
        .take(MAX_LINKS_PER_LINE)
        .map(|text| printed_path(&state, id, &shell_id, text).is_some())
        .collect()
}

/// Shows a path printed in a terminal in the file manager of the system: a
/// folder is opened, a file is shown selected inside its folder.
///
/// Nothing is ever *opened with its program* from here. The path comes from
/// program output, and opening a file that is a program would run it.
#[tauri::command]
pub fn reveal_path(
    app: AppHandle,
    state: State<'_, AppState>,
    id: u32,
    shell_id: String,
    text: String,
) -> Result<(), String> {
    let path = printed_path(&state, id, &shell_id, &text)
        .ok_or("that is not a file or folder of this machine")?;
    let shown = if path.is_dir() {
        app.opener().open_path(path.to_string_lossy(), None::<&str>)
    } else {
        app.opener().reveal_item_in_dir(&path)
    };
    shown.map_err(|error| error.to_string())
}

/// The bytes of a picture named in the terminal of session `id`, for a
/// thumbnail: a picture just pasted, or an image path a program printed.
///
/// The same rules as a link apply (`printed_path`: a file of this machine
/// that exists), plus two of its own: only the picture types the web view
/// draws as plain images (never SVG, which can carry scripts), and no more
/// than the size of a background picture. The bytes are only drawn.
#[tauri::command(async)]
pub fn image_preview(
    state: State<'_, AppState>,
    id: u32,
    shell_id: String,
    text: String,
) -> Result<Response, String> {
    let path = printed_path(&state, id, &shell_id, &text)
        .filter(|path| path.is_file())
        .ok_or("that is not a file of this machine")?;
    let extension = path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(str::to_ascii_lowercase)
        .unwrap_or_default();
    if !IMAGE_EXTENSIONS.contains(&extension.as_str()) {
        return Err("that is not a PNG, JPG, WebP or GIF picture".to_owned());
    }
    let size = std::fs::metadata(&path)
        .map_err(|error| error.to_string())?
        .len();
    if size > MAX_IMAGE_BYTES {
        return Err("the picture is larger than 25 MB".to_owned());
    }
    std::fs::read(&path)
        .map(Response::new)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn pty_write(state: State<'_, AppState>, id: u32, data: String) -> Result<(), String> {
    match state.sessions().get_mut(&id) {
        Some(session) => session
            .write(data.as_bytes())
            .map_err(|error| error.to_string()),
        // The shell just exited and the tab is closing: nothing to send to.
        None => Ok(()),
    }
}

#[tauri::command]
pub fn pty_resize(state: State<'_, AppState>, id: u32, cols: u16, rows: u16) -> Result<(), String> {
    match state.sessions().get(&id) {
        Some(session) => session
            .resize(cols, rows)
            .map_err(|error| error.to_string()),
        None => Ok(()),
    }
}

/// Ends a session. The UI calls this for every tab it closes, also after the
/// shell exited by itself, so this is the only place sessions are freed.
#[tauri::command]
pub fn pty_kill(state: State<'_, AppState>, id: u32) {
    // Closed by the user: how its shell ends now is not a fault.
    diagnostics::terminal_closing(id);
    // Dropping the session kills the process and closes the pseudo-terminal.
    state.sessions().remove(&id);
    state.places.forget(id);
    state.agents().remove(&id);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn home() -> Option<PathBuf> {
        Some(PathBuf::from(r"C:\Users\ana"))
    }

    #[test]
    fn a_terminal_of_a_project_starts_in_the_project_never_in_the_home_folder() {
        let project = PathBuf::from(r"C:\work\app");
        assert_eq!(
            start_folder(None, Some(Some(project.clone())), || None, home),
            Ok(Some(project))
        );
        // The folder of the project is gone: before, the shell started in
        // the home folder, and the file manager opened it.
        assert!(start_folder(None, Some(None), || None, home).is_err());
    }

    #[test]
    fn claude_code_keeps_its_classic_view_unless_the_user_chose_one() {
        let none = |_: &str| false;
        assert_eq!(
            claude_view(true, &none),
            Some((
                "CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN".to_owned(),
                "1".to_owned()
            ))
        );
        assert_eq!(claude_view(false, &none), None);
        // A variable of the user's own decides.
        assert_eq!(
            claude_view(true, &|key| key == "CLAUDE_CODE_NO_FLICKER"),
            None
        );
        assert_eq!(
            claude_view(true, &|key| key == "CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN"),
            None
        );
    }

    #[test]
    fn a_kept_folder_goes_first_and_outside_projects_the_chosen_one() {
        let kept = PathBuf::from(r"C:\work\app\src");
        assert_eq!(
            start_folder(Some(kept.clone()), Some(None), || None, home),
            Ok(Some(kept))
        );
        let chosen = PathBuf::from(r"D:\code");
        assert_eq!(
            start_folder(None, None, || Some(chosen.clone()), home),
            Ok(Some(chosen))
        );
        assert_eq!(start_folder(None, None, || None, home), Ok(home()));
    }

    #[test]
    fn a_terminal_opened_by_an_agent_starts_where_the_agent_was_started() {
        let here = std::env::temp_dir();
        assert_eq!(
            folder_beside(Some(Whereabouts::Local(here.clone()))),
            Some(here.clone())
        );
        // Gone, inside WSL, or not known: it starts where the others do.
        let gone = here.join("terminal-duck-no-such-folder");
        assert_eq!(folder_beside(Some(Whereabouts::Local(gone))), None);
        let wsl = Whereabouts::Elsewhere("/home/ana/app".to_owned());
        assert_eq!(folder_beside(Some(wsl)), None);
        assert_eq!(folder_beside(None), None);
    }

    #[test]
    fn the_window_says_the_terminal_beside_by_its_session() {
        let start: StartIn = serde_json::from_str(r#"{"projectId":null,"beside":7}"#).unwrap();
        assert_eq!(start.beside, Some(7));
        assert_eq!(start.folder, None);
    }
}
