//! IPC commands of the autopilot's rules file (see `term_config::autopilot`).
//!
//! The window names a project, never a file: the file is the one the user
//! picked in a dialog or the example written here. A rule is written to the
//! file only when the user approves it in the window.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};
use term_lang::tr;

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use term_config::{
    add_rule, autopilot_example_path, autopilot_files_path, autopilot_plan_template,
    autopilot_template, valid_autopilot_key, valid_rule, AutopilotFiles, RuleSection,
    AUTOPILOT_FILE_MAX,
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
        .set_title(tr!(
            "Reglas del piloto automático",
            "Rules of the autopilot"
        ))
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

/// Writes the rules file of the project (unless it is already there) in
/// the configuration folder, and remembers it: the example rules, or with
/// `kind` "plan" empty sections to fill while the user plans.
#[tauri::command]
pub fn autopilot_create(
    project_id: Option<String>,
    kind: Option<String>,
) -> Result<RulesFile, String> {
    let key = key_of(project_id)?;
    let template = match kind.as_deref() {
        None | Some("example") => autopilot_template(term_lang::current()),
        Some("plan") => autopilot_plan_template(term_lang::current()),
        Some(other) => return Err(format!("unknown kind of rules file: {other}")),
    };
    let path = autopilot_example_path(&key).ok_or("this system has no configuration folder")?;
    if !path.exists() {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder).map_err(|error| error.to_string())?;
        }
        fs::write(&path, template).map_err(|error| error.to_string())?;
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

/// A plan of Claude Code older than this is not the one on screen.
const PLAN_AGE_MAX: Duration = Duration::from_secs(6 * 60 * 60);

/// Whether `tail` can be the end of the name of a plan file: what the agent
/// shows of it on screen, at least the id of its session.
fn plan_tail(tail: &str) -> bool {
    tail.len() >= 12
        && tail.len() <= 200
        && tail.ends_with(".md")
        && tail
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

/// Where Claude Code keeps its plans: `plans` in its folder of settings.
fn plans_folder() -> Option<PathBuf> {
    let base = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| dirs::home_dir().map(|home| home.join(".claude")))?;
    Some(base.join("plans"))
}

/// The newest file in `folder` whose name ends with `tail`, written lately.
fn find_plan(folder: &Path, tail: &str, now: SystemTime) -> Option<PathBuf> {
    fs::read_dir(folder)
        .ok()?
        .flatten()
        .filter(|entry| entry.file_name().to_string_lossy().ends_with(tail))
        .filter_map(|entry| {
            let meta = entry.metadata().ok().filter(|meta| meta.is_file())?;
            let written = meta.modified().ok()?;
            let recent = now
                .duration_since(written)
                .map_or(true, |age| age <= PLAN_AGE_MAX);
            (recent && meta.len() <= AUTOPILOT_FILE_MAX).then(|| (written, entry.path()))
        })
        .max_by_key(|(written, _)| *written)
        .map(|(_, path)| path)
}

/// The text of the plan Claude Code asks to approve, found by the end of
/// its file name as the agent shows it on screen. `None` when there is no
/// such plan: the window reads the plan from the screen instead.
#[tauri::command]
pub fn autopilot_plan(tail: String) -> Option<String> {
    if !plan_tail(&tail) {
        return None;
    }
    let path = find_plan(&plans_folder()?, &tail, SystemTime::now())?;
    fs::read_to_string(path).ok()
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
        return Err(tr!(
            "not a rule: write it as «acción: patrón»",
            "not a rule: write it as «action: pattern»"
        )
        .into());
    }
    let path = file_of(&key)?.ok_or("the project has no rules file")?;
    let text = read(&path)?.text;
    fs::write(&path, add_rule(&text, section, &line)).map_err(|error| error.to_string())?;
    read(&path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_end_of_a_plan_file_name_is_taken() {
        assert!(plan_tail("170-485a-8203-567abc89df8b.md"));
        assert!(plan_tail("plan-of-hidden-forest-70ff93f6.md"));
        assert!(!plan_tail("../../secret.md"));
        assert!(!plan_tail("C:\\plans\\a-long-name.md"));
        assert!(!plan_tail("a.md"), "too short to name one plan");
        assert!(!plan_tail("170-485a-8203-567abc89df8b.txt"));
    }

    #[test]
    fn the_newest_recent_plan_with_that_end_is_found() {
        let folder = std::env::temp_dir().join(format!("plans-test-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join("plan-a-1234-5678-abcd.md"), "plan").unwrap();
        fs::write(folder.join("other-9999.md"), "other").unwrap();
        let now = SystemTime::now();

        let found = find_plan(&folder, "1234-5678-abcd.md", now);
        let later = find_plan(&folder, "1234-5678-abcd.md", now + PLAN_AGE_MAX * 2);
        let missing = find_plan(&folder, "0000-0000-0000.md", now);
        fs::remove_dir_all(&folder).unwrap();

        assert_eq!(found, Some(folder.join("plan-a-1234-5678-abcd.md")));
        assert_eq!(later, None, "an old plan is not the one on screen");
        assert_eq!(missing, None);
    }
}
