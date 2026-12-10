//! IPC commands of the autopilot's rules file (see `term_config::autopilot`).
//!
//! The window names a project, never a file: the file is the one the user
//! picked in a dialog or the example written here. A rule is written to the
//! file only when the user approves it in the window.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use term_config::{
    add_rule, autopilot_example_path, autopilot_files_path, valid_autopilot_key, valid_rule,
    AutopilotFiles, RuleSection, AUTOPILOT_FILE_MAX, AUTOPILOT_TEMPLATE,
};

/// The rules file of a project, as the window reads it.
#[derive(Serialize)]
pub struct RulesFile {
    /// Where it is, to show the user.
    path: String,
    text: String,
}

/// The key of a project in the list: its id, or `general`.
fn key_of(project_id: Option<String>) -> Result<String, String> {
    let key = project_id.unwrap_or_else(|| "general".to_string());
    if valid_autopilot_key(&key) {
        Ok(key)
    } else {
        Err("unknown project".into())
    }
}

fn list_path() -> Result<PathBuf, String> {
    autopilot_files_path().ok_or_else(|| "this system has no configuration folder".into())
}

/// The file the project uses, if it has one.
fn file_of(key: &str) -> Result<Option<PathBuf>, String> {
    Ok(AutopilotFiles::load(&list_path()?)
        .get(key)
        .map(PathBuf::from))
}

fn read(path: &Path) -> Result<RulesFile, String> {
    let size = fs::metadata(path).map_err(|error| error.to_string())?.len();
    if size > AUTOPILOT_FILE_MAX {
        return Err("the rules file is too large".into());
    }
    let text = fs::read_to_string(path).map_err(|error| error.to_string())?;
    Ok(RulesFile {
        path: path.to_string_lossy().into_owned(),
        text,
    })
}

fn remember(key: &str, path: &Path) -> Result<(), String> {
    let list_path = list_path()?;
    let mut files = AutopilotFiles::load(&list_path);
    files.set(key, path);
    files.save(&list_path).map_err(|error| error.to_string())
}

/// The rules of a project, read again from its file. `None` when it has no
/// file yet, or the file is gone.
#[tauri::command]
pub fn autopilot_rules(project_id: Option<String>) -> Result<Option<RulesFile>, String> {
    let key = key_of(project_id)?;
    match file_of(&key)? {
        Some(path) if path.is_file() => read(&path).map(Some),
        _ => Ok(None),
    }
}

/// Asks the user for a Markdown file with rules and remembers it for the
/// project. `None` when they cancel.
#[tauri::command]
pub async fn autopilot_choose(
    app: AppHandle,
    project_id: Option<String>,
) -> Result<Option<RulesFile>, String> {
    let key = key_of(project_id)?;
    let Some(picked) = app
        .dialog()
        .file()
        .set_title("Reglas del piloto automático")
        .add_filter("Markdown", &["md", "markdown", "txt"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    let file = read(&path)?;
    remember(&key, &path)?;
    Ok(Some(file))
}

/// Writes the example rules for the project (unless it is already there) in
/// the configuration folder, and remembers it.
#[tauri::command]
pub fn autopilot_create(project_id: Option<String>) -> Result<RulesFile, String> {
    let key = key_of(project_id)?;
    let path = autopilot_example_path(&key).ok_or("this system has no configuration folder")?;
    if !path.exists() {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder).map_err(|error| error.to_string())?;
        }
        fs::write(&path, AUTOPILOT_TEMPLATE).map_err(|error| error.to_string())?;
    }
    remember(&key, &path)?;
    read(&path)
}

/// Opens the project's rules file in the user's editor.
#[tauri::command]
pub fn autopilot_open(app: AppHandle, project_id: Option<String>) -> Result<(), String> {
    let key = key_of(project_id)?;
    let path = file_of(&key)?.ok_or("the project has no rules file")?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

/// Adds a rule the user approved to the project's rules file, at the end of
/// its section (`allow`, `deny` or `ask`), and returns the file as it is now.
#[tauri::command]
pub fn autopilot_add_rule(
    project_id: Option<String>,
    section: String,
    line: String,
) -> Result<RulesFile, String> {
    let key = key_of(project_id)?;
    let section = RuleSection::parse(&section).ok_or("unknown section")?;
    if !valid_rule(&line) {
        return Err("not a rule: write it as «acción: patrón»".into());
    }
    let path = file_of(&key)?.ok_or("the project has no rules file")?;
    let text = read(&path)?.text;
    fs::write(&path, add_rule(&text, section, &line)).map_err(|error| error.to_string())?;
    read(&path)
}
