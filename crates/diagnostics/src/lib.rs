//! How well the app runs and what went wrong, kept on this machine.
//!
//! - [`log`]: a text file with one line per event, that makes room for
//!   itself.
//! - [`faults`]: the history of faults, each one once with how many times
//!   it came back.
//! - [`checks`]: what «Comprobar ahora» measured, judged.
//! - [`report`]: what the user may share, and the address of a new issue.
//!
//! Every text goes through [`redact`] before it is written: no keys, no
//! name of the user in a path, no control characters. The commands the user
//! types, what the terminals show and the clipboard are never given to it.
//! Nothing here sends anything anywhere.

pub mod checks;
pub mod faults;
pub mod log;
pub mod redact;
pub mod report;
mod time;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError, TryLockError};

use serde::{Deserialize, Serialize};

pub use checks::{judge, Check, Measured, Verdict};
pub use faults::{Fault, Faults};
pub use log::Log;
pub use redact::Redactor;
pub use report::{issue_url, report, About};
pub use time::{now_ms, rfc3339};

/// How much an event matters. Warnings and errors go to the history of
/// faults; every level goes to the log, from the one the user chose.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    Info,
    Warn,
    Error,
}

impl Level {
    /// The level the configuration names: `info`, `warn` or `error`.
    /// Anything else is `info`.
    pub fn parse(name: &str) -> Self {
        match name.trim().to_ascii_lowercase().as_str() {
            "error" => Self::Error,
            "warn" | "warning" => Self::Warn,
            _ => Self::Info,
        }
    }

    /// As the log writes it.
    pub fn label(self) -> &'static str {
        match self {
            Self::Info => "INFO",
            Self::Warn => "WARN",
            Self::Error => "ERROR",
        }
    }

    fn from_u8(value: u8) -> Self {
        match value {
            2 => Self::Error,
            1 => Self::Warn,
            _ => Self::Info,
        }
    }
}

/// The log and the history of faults, together: what the app writes to.
pub struct Recorder {
    redactor: Redactor,
    folder: Option<PathBuf>,
    log: Option<Log>,
    faults: Mutex<Faults>,
    faults_path: Option<PathBuf>,
    /// The lowest level that goes to the log.
    level: AtomicU8,
    version: String,
}

impl Recorder {
    /// Opens the log and the history in `folder`. Without a folder, or when
    /// it cannot be written, the app runs on and nothing is kept.
    pub fn open(folder: Option<PathBuf>, home: Option<&Path>, version: &str) -> Self {
        let log = folder.as_deref().and_then(|folder| Log::open(folder).ok());
        let faults_path = folder.as_ref().map(|folder| folder.join(faults::FILE_NAME));
        let mut faults = faults_path.as_deref().map(Faults::load).unwrap_or_default();
        faults.prune(now_ms());
        Self {
            redactor: Redactor::new(home),
            folder,
            log,
            faults: Mutex::new(faults),
            faults_path,
            level: AtomicU8::new(Level::Info as u8),
            version: version.to_owned(),
        }
    }

    /// The lowest level that goes to the log from now on.
    pub fn set_level(&self, level: Level) {
        self.level.store(level as u8, Ordering::Relaxed);
    }

    pub fn level(&self) -> Level {
        Level::from_u8(self.level.load(Ordering::Relaxed))
    }

    /// Writes an event. A warning or an error also goes to the history:
    /// the fault, as it is now, is returned.
    pub fn record(&self, level: Level, area: &str, code: &str, message: &str) -> Option<Fault> {
        let (area, code) = (tag(area), tag(code));
        let message = self.redactor.clean(message);
        let at_ms = now_ms();
        if level >= self.level() {
            if let Some(log) = &self.log {
                log.write(at_ms, level, &area, &code, &message);
            }
        }
        if level == Level::Info {
            return None;
        }
        let mut faults = lock(&self.faults);
        let fault = faults.record(self.event(level, &area, &code, &message, at_ms));
        self.save(&faults);
        Some(fault)
    }

    /// The same for a panic: gives up on what another thread holds, since
    /// the panic may have happened while this thread held it.
    pub fn record_panic(&self, message: &str) {
        let message = self.redactor.clean(message);
        let at_ms = now_ms();
        if let Some(log) = &self.log {
            log.try_write(at_ms, Level::Error, "panic", "crash", &message);
        }
        let mut faults = match self.faults.try_lock() {
            Ok(faults) => faults,
            Err(TryLockError::Poisoned(poisoned)) => poisoned.into_inner(),
            Err(TryLockError::WouldBlock) => return,
        };
        faults.record(self.event(Level::Error, "panic", "crash", &message, at_ms));
        self.save(&faults);
    }

    fn event<'a>(
        &'a self,
        level: Level,
        area: &'a str,
        code: &'a str,
        message: &'a str,
        at_ms: u64,
    ) -> faults::Event<'a> {
        faults::Event {
            level,
            area,
            code,
            message,
            version: &self.version,
            at_ms,
        }
    }

    fn save(&self, faults: &Faults) {
        if let Some(path) = &self.faults_path {
            // A history that cannot be written must not stop the app.
            let _ = faults.save(path);
        }
    }

    /// Every fault kept, the one seen last first.
    pub fn faults(&self) -> Vec<Fault> {
        lock(&self.faults).newest_first()
    }

    /// Errors the user has not looked at.
    pub fn unseen(&self) -> usize {
        lock(&self.faults).unseen()
    }

    /// The user looked at the history.
    pub fn mark_seen(&self) {
        let mut faults = lock(&self.faults);
        if faults.faults.iter().any(|fault| !fault.seen) {
            faults.mark_seen();
            self.save(&faults);
        }
    }

    /// Forgets every fault and empties the log.
    pub fn clear(&self) {
        let mut faults = lock(&self.faults);
        faults.faults.clear();
        self.save(&faults);
        if let Some(log) = &self.log {
            log.clear();
        }
    }

    /// The last `count` lines of the log, oldest first.
    pub fn tail(&self, count: usize) -> Vec<String> {
        self.log
            .as_ref()
            .map(|log| log.tail(count))
            .unwrap_or_default()
    }

    pub fn redactor(&self) -> &Redactor {
        &self.redactor
    }

    /// The folder of the log, if there is one.
    pub fn folder(&self) -> Option<&Path> {
        self.folder.as_deref()
    }

    pub fn version(&self) -> &str {
        &self.version
    }
}

/// An area or a code as the log writes it: lowercase letters, digits and
/// `_`, at most 40 of them.
pub fn tag(text: &str) -> String {
    let tag: String = text
        .chars()
        .filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == '_')
        .take(40)
        .collect();
    if tag.is_empty() {
        "unknown".to_owned()
    } else {
        tag
    }
}

/// Whether `text` is already a valid area or code.
pub fn is_tag(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 40
        && text
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn levels_are_read_from_the_configuration_and_ordered() {
        assert_eq!(Level::parse("error"), Level::Error);
        assert_eq!(Level::parse(" WARN "), Level::Warn);
        assert_eq!(Level::parse("todo"), Level::Info);
        assert!(Level::Info < Level::Warn && Level::Warn < Level::Error);
    }

    #[test]
    fn a_recorder_writes_the_log_and_keeps_warnings_and_errors() {
        let dir = tempfile::tempdir().unwrap();
        let home = dir.path().join("home");
        let recorder = Recorder::open(Some(dir.path().join("logs")), Some(&home), "0.3.0");
        let path = format!("{}\\a.txt", home.display());
        assert!(recorder
            .record(Level::Info, "app", "started", "listo")
            .is_none());
        let fault = recorder
            .record(
                Level::Error,
                "config",
                "unreadable",
                &format!("no se lee {path}"),
            )
            .unwrap();
        assert_eq!(fault.message, "no se lee ~\\a.txt");
        recorder.record(Level::Warn, "perf", "slow_start", "6000 ms");
        assert_eq!(recorder.faults().len(), 2);
        assert_eq!(recorder.unseen(), 1);
        assert_eq!(recorder.tail(10).len(), 3);

        // The history outlives the app.
        let again = Recorder::open(Some(dir.path().join("logs")), Some(&home), "0.3.1");
        assert_eq!(again.faults().len(), 2);
        again.mark_seen();
        assert_eq!(again.unseen(), 0);
        again.record_panic("index out of bounds at src/x.rs:3");
        assert_eq!(again.faults()[0].area, "panic");
        assert_eq!(again.faults()[0].since, "0.3.1");

        again.clear();
        assert!(again.faults().is_empty());
        assert!(again.tail(10).is_empty());
    }

    #[test]
    fn the_log_keeps_only_the_chosen_level_but_the_history_keeps_all_faults() {
        let dir = tempfile::tempdir().unwrap();
        let recorder = Recorder::open(Some(dir.path().to_path_buf()), None, "0.3.0");
        recorder.set_level(Level::Error);
        recorder.record(Level::Info, "app", "started", "x");
        recorder.record(Level::Warn, "perf", "slow", "y");
        assert!(recorder.tail(10).is_empty());
        assert_eq!(recorder.faults().len(), 1);
    }

    #[test]
    fn without_a_folder_nothing_is_kept_and_nothing_fails() {
        let recorder = Recorder::open(None, None, "0.3.0");
        assert!(recorder.record(Level::Error, "a", "b", "c").is_some());
        assert!(recorder.tail(5).is_empty());
        assert_eq!(recorder.folder(), None);
    }

    #[test]
    fn areas_and_codes_are_short_lowercase_words() {
        assert_eq!(tag("spawn_failed"), "spawn_failed");
        assert_eq!(tag("Bad Code!"), "adode");
        assert_eq!(tag("../../x"), "x");
        assert_eq!(tag(""), "unknown");
        assert!(is_tag("slow_ipc"));
        assert!(!is_tag("Slow"));
        assert!(!is_tag(&"a".repeat(41)));
    }
}
