//! New versions of the app, from its releases on GitHub.
//!
//! The endpoint and the public key are in `tauri.conf.json`: the address
//! is the `latest.json` of the release marked as the latest one, and only
//! a file signed with the private key of Terminal_Duck is accepted. A
//! draft or a pre-release is not seen by anyone.
//!
//! What the user sees: nothing, until a new version has been downloaded
//! and its signature checked. Then an icon tells them. They can install it
//! at once from there (the terminals close, so only when they say so), and
//! otherwise it is installed when the app closes.

use std::sync::Mutex;
use std::time::Duration;
use term_lang::trf;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::state::AppState;

/// Event sent to the UI when a new version is ready to install.
const UPDATE_READY: &str = "update-ready";
/// Time between two looks at GitHub.
const CHECK_EVERY: Duration = Duration::from_secs(6 * 3600);
/// Time after start before the first look: the start of the app comes first.
const FIRST_CHECK_AFTER: Duration = Duration::from_secs(20);

/// A new version, downloaded and checked, waiting to be installed.
struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

/// The new version waiting to be installed, if there is one.
#[derive(Default)]
pub struct Updates {
    ready: Mutex<Option<Ready>>,
}

/// What the UI is told about a new version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct UpdateInfo {
    /// The version as the release numbers it, for example `0.1.2`.
    pub version: String,
    /// What the release says about itself. Shown as plain text.
    pub notes: Option<String>,
}

impl Updates {
    fn lock(&self) -> std::sync::MutexGuard<'_, Option<Ready>> {
        self.ready
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// The version waiting to be installed.
    pub fn info(&self) -> Option<UpdateInfo> {
        self.lock().as_ref().map(|ready| UpdateInfo {
            version: ready.update.version.clone(),
            notes: ready.update.body.clone(),
        })
    }
}

/// Starts looking for new versions, unless the configuration turns it off.
pub fn start(app: &AppHandle) {
    if !app.state::<AppState>().config().updates.check {
        return;
    }
    let app = app.clone();
    // A thread of its own: it sleeps most of the time.
    std::thread::spawn(move || {
        std::thread::sleep(FIRST_CHECK_AFTER);
        loop {
            // A failed look (no network, no release with updates yet) is
            // silent: the next one may work.
            let looked = tauri::async_runtime::block_on(look(&app));
            crate::diagnostics::update_looked(looked.map_err(|error| error.to_string()));
            // The configuration can be edited while the app runs.
            if app.state::<AppState>().config().updates.check {
                crate::skynnet_update::look(&app);
            }
            std::thread::sleep(CHECK_EVERY);
        }
    });
}

/// Looks at GitHub once and downloads a newer version, if there is one.
async fn look(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let updates = app.state::<Updates>();
    if updates.lock().is_some() {
        return Ok(());
    }
    // The configuration can be edited while the app runs.
    if !app.state::<AppState>().config().updates.check {
        return Ok(());
    }
    let Some(update) = app.updater()?.check().await? else {
        return Ok(());
    };
    // `download` refuses a file whose signature is not ours.
    let bytes = update.download(|_, _| {}, || {}).await?;
    *updates.lock() = Some(Ready { update, bytes });
    if let Some(info) = updates.info() {
        let _ = app.emit(UPDATE_READY, info);
    }
    Ok(())
}

/// Installs the waiting version now and starts it. On Windows the installer
/// takes over and this process ends at once.
pub fn install_now(app: &AppHandle) -> Result<(), String> {
    let Some(ready) = app.state::<Updates>().lock().take() else {
        return Err("no new version is ready".into());
    };
    let update = ready.update.restart_after_install(true);
    update.install(&ready.bytes).map_err(|error| {
        crate::diagnostics::error(
            "update",
            "not_installed",
            trf!(
                "La versión nueva no se instaló: {error}",
                "The new version was not installed: {error}"
            ),
        );
        error.to_string()
    })?;
    // Linux: the new version is in place; start it.
    app.restart();
}

/// Installs the waiting version as the app closes, without starting it
/// again: the next time the user opens the app, it is the new version.
pub fn install_on_exit(app: &AppHandle) {
    let Some(ready) = app.state::<Updates>().lock().take() else {
        return;
    };
    let update = ready.update.restart_after_install(false);
    if let Err(error) = update.install(&ready.bytes) {
        crate::diagnostics::error(
            "update",
            "not_installed",
            trf!(
                "La versión nueva no se instaló al cerrar: {error}",
                "The new version was not installed on closing: {error}"
            ),
        );
    }
}
