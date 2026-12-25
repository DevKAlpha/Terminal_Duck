//! The history of faults: each fault once, with how many times it came
//! back, since which version and when it was last seen.
//!
//! Two events are the same fault when their area, their code and their
//! message match once numbers are set aside: "exited with code 1" and
//! "exited with code 2" are one fault seen twice.

use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::Level;

/// Name of the history file, next to the log.
pub const FILE_NAME: &str = "faults.json";
/// Faults kept at most: the ones seen longest ago go first.
pub const MAX_FAULTS: usize = 200;
/// A fault not seen for this long is forgotten.
pub const MAX_AGE_MS: u64 = 90 * 24 * 3600 * 1000;

/// One fault, however many times it happened.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Fault {
    /// What part of the app: `config`, `pty`, `ui`, `panic`…
    pub area: String,
    /// What went wrong, as a short fixed code: `spawn_failed`.
    pub code: String,
    /// The message of its last time, already clean.
    pub message: String,
    pub level: Level,
    /// The version it happened in the first time, and the last time.
    pub since: String,
    pub version: String,
    /// When it happened the first and the last time, in ms since 1970.
    pub first_seen: u64,
    pub last_seen: u64,
    pub count: u32,
    /// Whether the user looked at the history since it last happened.
    pub seen: bool,
}

/// A new event for the history.
#[derive(Debug, Clone, Copy)]
pub struct Event<'a> {
    pub level: Level,
    pub area: &'a str,
    pub code: &'a str,
    /// Already clean.
    pub message: &'a str,
    pub version: &'a str,
    pub at_ms: u64,
}

/// Every fault kept, as the file holds them.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Faults {
    pub faults: Vec<Fault>,
}

impl Faults {
    /// Reads the history. A missing or broken file is an empty history: the
    /// history must never stop the app from opening.
    pub fn load(path: &Path) -> Self {
        fs::read(path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    /// Writes the history to a file beside it first, so a crash halfway
    /// leaves the old one whole.
    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        let text = serde_json::to_vec_pretty(self).map_err(io::Error::other)?;
        let partial = path.with_extension("json.tmp");
        fs::write(&partial, text)?;
        fs::rename(&partial, path)
    }

    /// Counts `event` in, under the fault it is the same as or as a new one.
    /// Returns the fault as it is now.
    pub fn record(&mut self, event: Event<'_>) -> Fault {
        let key = key(event.area, event.code, event.message);
        let fault = match self
            .faults
            .iter_mut()
            .find(|fault| key == self::key(&fault.area, &fault.code, &fault.message))
        {
            Some(fault) => {
                fault.count = fault.count.saturating_add(1);
                fault.message = event.message.to_owned();
                fault.level = fault.level.max(event.level);
                fault.version = event.version.to_owned();
                fault.last_seen = event.at_ms;
                fault.seen = false;
                fault.clone()
            }
            None => {
                let fault = Fault {
                    area: event.area.to_owned(),
                    code: event.code.to_owned(),
                    message: event.message.to_owned(),
                    level: event.level,
                    since: event.version.to_owned(),
                    version: event.version.to_owned(),
                    first_seen: event.at_ms,
                    last_seen: event.at_ms,
                    count: 1,
                    seen: false,
                };
                self.faults.push(fault.clone());
                fault
            }
        };
        self.prune(event.at_ms);
        fault
    }

    /// Forgets the faults not seen for [`MAX_AGE_MS`], and the ones seen
    /// longest ago beyond [`MAX_FAULTS`].
    pub fn prune(&mut self, now_ms: u64) {
        self.faults
            .retain(|fault| now_ms.saturating_sub(fault.last_seen) <= MAX_AGE_MS);
        if self.faults.len() > MAX_FAULTS {
            self.faults
                .sort_by_key(|fault| std::cmp::Reverse(fault.last_seen));
            self.faults.truncate(MAX_FAULTS);
        }
    }

    /// The faults, the one seen last first.
    pub fn newest_first(&self) -> Vec<Fault> {
        let mut faults = self.faults.clone();
        faults.sort_by_key(|fault| std::cmp::Reverse(fault.last_seen));
        faults
    }

    /// Errors the user has not looked at yet. Warnings (a slow start) are
    /// listed but do not call for attention.
    pub fn unseen(&self) -> usize {
        self.faults
            .iter()
            .filter(|fault| !fault.seen && fault.level == Level::Error)
            .count()
    }

    pub fn mark_seen(&mut self) {
        for fault in &mut self.faults {
            fault.seen = true;
        }
    }
}

/// What makes two events the same fault: words with digits count as one.
fn key(area: &str, code: &str, message: &str) -> String {
    let words: Vec<&str> = message
        .split_whitespace()
        .map(|word| {
            if word.chars().any(|c| c.is_ascii_digit()) {
                "#"
            } else {
                word
            }
        })
        .collect();
    format!("{area}/{code}/{}", words.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(code: &str, message: &'static str, at_ms: u64) -> Event<'static> {
        let code: &'static str = Box::leak(code.to_owned().into_boxed_str());
        Event {
            level: Level::Error,
            area: "pty",
            code,
            message,
            version: "0.3.0",
            at_ms,
        }
    }

    #[test]
    fn the_same_fault_is_counted_not_repeated() {
        let mut faults = Faults::default();
        faults.record(event(
            "exited_early",
            "PowerShell salió con el código 1",
            10,
        ));
        let again = faults.record(Event {
            version: "0.3.1",
            ..event("exited_early", "PowerShell salió con el código 2", 20)
        });
        assert_eq!(faults.faults.len(), 1);
        assert_eq!(again.count, 2);
        assert_eq!(again.first_seen, 10);
        assert_eq!(again.last_seen, 20);
        assert_eq!(again.since, "0.3.0");
        assert_eq!(again.version, "0.3.1");
        assert_eq!(again.message, "PowerShell salió con el código 2");

        faults.record(event("exited_early", "WSL salió con el código 1", 30));
        faults.record(event(
            "spawn_failed",
            "PowerShell salió con el código 1",
            40,
        ));
        assert_eq!(faults.faults.len(), 3);
    }

    #[test]
    fn looking_at_the_history_marks_it_seen_until_the_next_error() {
        let mut faults = Faults::default();
        faults.record(event("a", "uno", 1));
        faults.record(Event {
            level: Level::Warn,
            ..event("slow", "lento", 2)
        });
        assert_eq!(faults.unseen(), 1);
        faults.mark_seen();
        assert_eq!(faults.unseen(), 0);
        faults.record(event("a", "uno", 3));
        assert_eq!(faults.unseen(), 1);
    }

    #[test]
    fn old_faults_are_forgotten_and_the_list_has_a_limit() {
        let mut faults = Faults::default();
        faults.record(event("old", "viejo", 0));
        for n in 0..MAX_FAULTS as u64 + 5 {
            faults.record(event(&format!("c{n}"), "x", MAX_AGE_MS + 10 + n));
        }
        assert_eq!(faults.faults.len(), MAX_FAULTS);
        assert!(faults.faults.iter().all(|fault| fault.code != "old"));
        assert!(faults.faults.iter().all(|fault| fault.code != "c0"));
        let newest = faults.newest_first();
        assert_eq!(newest[0].code, format!("c{}", MAX_FAULTS + 4));
    }

    #[test]
    fn the_history_survives_on_disk_and_a_broken_file_is_empty() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("logs").join(FILE_NAME);
        let mut faults = Faults::default();
        faults.record(event("a", "uno", 1));
        faults.save(&path).unwrap();
        assert_eq!(Faults::load(&path), faults);
        assert!(!path.with_extension("json.tmp").exists());

        fs::write(&path, "{ roto").unwrap();
        assert_eq!(Faults::load(&path), Faults::default());
        assert_eq!(
            Faults::load(&dir.path().join("no-existe.json")),
            Faults::default()
        );
    }
}
