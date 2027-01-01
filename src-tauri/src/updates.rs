//! New versions of the app, from its releases on GitHub.
//!
//! The endpoint and the public key are in `tauri.conf.json`: the address
//! is the `latest.json` of the release marked as the latest one, and only
//! a file signed with the private key of Terminal_Duck is accepted. A
//! draft or a pre-release is not seen by anyone.
//!
//! What the user sees: an icon as soon as there is a new version. It
//! downloads by itself, and its signature is checked. Then they can install
//! it at once (the terminals close, so only when they say so), and otherwise
//! it is installed when the app closes. «Actualizaciones», in the settings,
//! tells at any time how all this goes, and looks when they ask.

use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use term_lang::trf;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::state::AppState;

/// Event sent to the UI with each change of [`UpdateStatus`].
const UPDATE_CHANGED: &str = "update-changed";
/// The copy for tests only tells: what it would install is the real app.
const INSTALLS: bool = !cfg!(feature = "qa");
/// Time between two looks at GitHub.
const CHECK_EVERY: Duration = Duration::from_secs(6 * 3600);
/// Time after start before the first look: the start of the app comes first.
const FIRST_CHECK_AFTER: Duration = Duration::from_secs(20);

/// A new version, downloaded and checked, waiting to be installed.
struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

/// What is known of the next version.
#[derive(Default)]
pub struct Updates {
    status: Mutex<UpdateStatus>,
    ready: Mutex<Option<Ready>>,
}

/// What the app is doing about the next version.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Stage {
    #[default]
    Idle,
    Looking,
    Downloading,
    /// Downloaded and checked: it installs when the app closes.
    Ready,
}

/// What the UI is told.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize)]
pub struct UpdateStatus {
    stage: Stage,
    /// The new version, from the moment it is known.
    new: Option<UpdateInfo>,
    /// Of the download, from 0 to 100.
    percent: u8,
    /// When GitHub last answered, in milliseconds since 1970.
    looked_at: Option<u64>,
    /// Why the last look, download or installation failed.
    error: Option<String>,
}

impl UpdateStatus {
    /// Starts a look. Only one at a time, and none once a version waits.
    fn begin(&mut self) -> bool {
        if self.stage != Stage::Idle {
            return false;
        }
        self.stage = Stage::Looking;
        self.error = None;
        true
    }

    /// GitHub answered: there is a new version, or there is none.
    fn answered(&mut self, new: Option<UpdateInfo>, at: Option<u64>) {
        self.stage = if new.is_some() && INSTALLS {
            Stage::Downloading
        } else {
            Stage::Idle
        };
        self.new = new;
        self.percent = 0;
        self.looked_at = at;
    }

    /// It did not work. What is known of the new version stays.
    fn failed(&mut self, error: String) {
        self.stage = Stage::Idle;
        self.percent = 0;
        self.error = Some(error);
    }
}

/// How much of a download has arrived, when its size is known.
fn percent(received: u64, total: Option<u64>) -> Option<u8> {
    let whole = total.filter(|total| *total > 0)?;
    u8::try_from(received.min(whole) * 100 / whole).ok()
}

fn now() -> Option<u64> {
    let since = SystemTime::now().duration_since(UNIX_EPOCH).ok()?;
    u64::try_from(since.as_millis()).ok()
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
    fn ready(&self) -> MutexGuard<'_, Option<Ready>> {
        self.ready.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn status(&self) -> UpdateStatus {
        self.status
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

/// Changes what is known, and tells the UI.
fn change<T>(app: &AppHandle, how: impl FnOnce(&mut UpdateStatus) -> T) -> T {
    let updates = app.state::<Updates>();
    let mut status = updates
        .status
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    let before = status.clone();
    let result = how(&mut status);
    if *status != before {
        // Sent before the lock opens: the UI hears the changes in order.
        let _ = app.emit(UPDATE_CHANGED, status.clone());
    }
    result
}

/// Looks for new versions now and then, unless the configuration says no.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    // A thread of its own: it sleeps most of the time.
    std::thread::spawn(move || {
        std::thread::sleep(FIRST_CHECK_AFTER);
        loop {
            // Read each time: the user can change it while the app runs.
            if app.state::<AppState>().config().updates.check {
                look(&app);
            }
            std::thread::sleep(CHECK_EVERY);
        }
    });
}

/// Looks once for a new version of the app, which it downloads, and of
/// BrowserSkynnet. It waits for the network: never from the main thread.
///
/// A failed look (no network, most of the time) does not bother anyone:
/// «Actualizaciones» says it to who opens it, and the next one may work.
pub fn look(app: &AppHandle) {
    if change(app, UpdateStatus::begin) {
        let looked = tauri::async_runtime::block_on(fetch(app)).map_err(|error| error.to_string());
        if let Err(error) = &looked {
            change(app, |status| status.failed(error.clone()));
        }
        crate::diagnostics::update_looked(looked);
    }
    crate::skynnet_update::look(app);
}

/// Asks GitHub, and downloads a newer version if there is one.
async fn fetch(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let update = app.updater()?.check().await?;
    let new = update.as_ref().map(|update| UpdateInfo {
        version: update.version.clone(),
        notes: update.body.clone(),
    });
    change(app, |status| status.answered(new, now()));
    let Some(update) = update.filter(|_| INSTALLS) else {
        return Ok(());
    };
    let mut received = 0;
    let on_part = |part: usize, total: Option<u64>| {
        received += part as u64;
        if let Some(percent) = percent(received, total) {
            change(app, |status| status.percent = percent);
        }
    };
    // `download` refuses a file whose signature is not ours.
    let bytes = update.download(on_part, || {}).await?;
    *app.state::<Updates>().ready() = Some(Ready { update, bytes });
    change(app, |status| status.stage = Stage::Ready);
    Ok(())
}

/// Installs the waiting version now and starts it. On Windows the installer
/// takes over and this process ends at once.
pub fn install_now(app: &AppHandle) -> Result<(), String> {
    let Some(ready) = app.state::<Updates>().ready().take() else {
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
        // It is gone from memory: another look brings it again.
        change(app, |status| status.failed(error.to_string()));
        error.to_string()
    })?;
    // Linux: the new version is in place; start it.
    app.restart();
}

/// Installs the waiting version as the app closes, without starting it
/// again: the next time the user opens the app, it is the new version.
pub fn install_on_exit(app: &AppHandle) {
    let Some(ready) = app.state::<Updates>().ready().take() else {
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

#[cfg(test)]
mod tests {
    use super::*;

    fn new(version: &str) -> Option<UpdateInfo> {
        Some(UpdateInfo {
            version: version.into(),
            notes: None,
        })
    }

    #[test]
    fn a_new_version_is_told_before_it_is_downloaded() {
        let mut status = UpdateStatus::default();
        assert!(status.begin());
        assert_eq!(status.stage, Stage::Looking);
        status.answered(new("0.3.1"), Some(5));
        assert_eq!(status.new, new("0.3.1"));
        assert_eq!(status.looked_at, Some(5));
        let expected = if INSTALLS {
            Stage::Downloading
        } else {
            Stage::Idle
        };
        assert_eq!(status.stage, expected);
    }

    #[test]
    fn only_one_look_at_a_time_and_none_once_a_version_waits() {
        for stage in [Stage::Looking, Stage::Downloading, Stage::Ready] {
            let mut status = UpdateStatus {
                stage,
                ..UpdateStatus::default()
            };
            assert!(!status.begin(), "{stage:?}");
            assert_eq!(status.stage, stage);
        }
    }

    #[test]
    fn a_failure_keeps_what_was_known_and_can_be_tried_again() {
        let mut status = UpdateStatus::default();
        status.answered(new("0.3.1"), Some(5));
        status.percent = 40;
        status.failed("sin red".into());
        assert_eq!(status.stage, Stage::Idle);
        assert_eq!(status.percent, 0);
        assert_eq!(status.new, new("0.3.1"));
        assert_eq!(status.error.as_deref(), Some("sin red"));
        assert!(status.begin());
        assert_eq!(status.error, None);
        // The release was taken down meanwhile: nothing is new.
        status.answered(None, Some(9));
        assert_eq!(status.new, None);
        assert_eq!(status.stage, Stage::Idle);
    }

    #[test]
    fn the_percent_needs_a_size_and_never_passes_100() {
        assert_eq!(percent(50, Some(200)), Some(25));
        assert_eq!(percent(300, Some(200)), Some(100));
        assert_eq!(percent(50, Some(0)), None);
        assert_eq!(percent(50, None), None);
    }
}
