//! New versions of BrowserSkynnet, the program agents browse with in the
//! background.
//!
//! It looks for its own releases, checks who signed them and takes the place
//! of the old one while agents use it: `browser-skynnet update`. This app
//! asks it whenever it looks for its own new versions, and tells the user
//! with the same icon. Nothing is installed until they say so.

use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::{Mutex, PoisonError};

use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager, State};
use term_lang::tr;

use crate::updates::UpdateInfo;

/// Event sent to the UI when there is a new version, or there no longer is.
const UPDATE_CHANGED: &str = "skynnet-update";

/// The new version the user can install, if there is one.
#[derive(Default)]
pub struct SkynnetUpdate {
    new: Mutex<Option<UpdateInfo>>,
}

fn program() -> Option<PathBuf> {
    #[cfg(windows)]
    return crate::skynnet::installed();
    #[cfg(not(windows))]
    None
}

/// Asks the program, when it is installed, if it has a new version. One too
/// old to know says it does not understand: nothing is told then.
pub fn look(app: &AppHandle) {
    let Some(program) = program() else {
        return tell(app, None);
    };
    match run(&program, &["update", "--check"]).and_then(|said| read(&said)) {
        Ok(new) => tell(app, new),
        // No network, most of the time. What was known stays.
        Err(error) => crate::diagnostics::info("update", "browser_check_failed", error),
    }
}

/// Keeps what is known, and tells the UI when it changes.
fn tell(app: &AppHandle, new: Option<UpdateInfo>) {
    let state = app.state::<SkynnetUpdate>();
    let mut known = state.new.lock().unwrap_or_else(PoisonError::into_inner);
    if *known != new {
        known.clone_from(&new);
        drop(known);
        let _ = app.emit(UPDATE_CHANGED, new);
    }
}

/// What the program answers: `{"version":"0.4.0","new":null}`, or the version
/// and the notes of the new one.
fn read(said: &str) -> Result<Option<UpdateInfo>, String> {
    let said: Value = serde_json::from_str(said).map_err(|error| error.to_string())?;
    let new = said.get("new").ok_or("no «new» in the answer")?;
    if new.is_null() {
        return Ok(None);
    }
    let version = new["version"].as_str().ok_or("no version in the answer")?;
    Ok(Some(UpdateInfo {
        version: version.to_owned(),
        notes: new["notes"]
            .as_str()
            .filter(|notes| !notes.is_empty())
            .map(str::to_owned),
    }))
}

/// Runs the program to its end. Gives what it said, or why it failed.
fn run(program: &std::path::Path, args: &[&str]) -> Result<String, String> {
    let mut command = Command::new(program);
    command.args(args).stdin(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        /// No console window flashes while it runs.
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let output = command.output().map_err(|error| error.to_string())?;
    if output.status.success() {
        return Ok(String::from_utf8_lossy(&output.stdout).into_owned());
    }
    let said = String::from_utf8_lossy(&output.stderr);
    let said = said
        .lines()
        .find(|line| !line.trim().is_empty())
        .unwrap_or(tr!("falló", "failed"));
    let said = said.trim().trim_start_matches("Error: ");
    Err(said.chars().take(200).collect())
}

/// The new version the user can install, if there is one.
#[tauri::command]
pub fn skynnet_update_status(state: State<'_, SkynnetUpdate>) -> Option<UpdateInfo> {
    state
        .new
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .clone()
}

/// Installs it. Asked for by the user only. Terminals and agents go on.
#[tauri::command(async)]
pub fn skynnet_update_install(app: AppHandle) -> Result<(), String> {
    let program =
        program().ok_or_else(|| tr!("no está instalado", "it is not installed").to_owned())?;
    run(&program, &["update"]).inspect_err(|error| {
        crate::diagnostics::error("update", "browser_not_installed", error);
    })?;
    tell(&app, None);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_version_is_read_with_its_notes() {
        let new = read(r#"{"version":"0.4.0","new":{"version":"0.4.1","notes":"Cambios"}}"#);
        let new = new.unwrap().unwrap();
        assert_eq!(new.version, "0.4.1");
        assert_eq!(new.notes.as_deref(), Some("Cambios"));
        let new = read(r#"{"version":"0.4.0","new":{"version":"0.4.1","notes":""}}"#);
        assert_eq!(new.unwrap().unwrap().notes, None);
    }

    #[test]
    fn the_latest_version_has_nothing_new() {
        assert_eq!(read(r#"{"version":"0.4.0","new":null}"#), Ok(None));
    }

    #[test]
    fn anything_else_is_not_an_answer() {
        for said in [
            "",
            "no existe la orden",
            "{}",
            r#"{"new":{"notes":"Cambios"}}"#,
        ] {
            assert!(read(said).is_err(), "{said}");
        }
    }
}
