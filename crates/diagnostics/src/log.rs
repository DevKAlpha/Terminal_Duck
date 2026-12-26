//! The log: a text file with one line per event, that makes room for itself.
//!
//! When the file passes [`MAX_BYTES`] it becomes `terminal-duck.1.log`, the
//! one before becomes `.2`, and so on up to [`KEEP`] old files. The oldest
//! is deleted, so the log never takes more than a few megabytes.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError, TryLockError};

use crate::time::rfc3339;
use crate::Level;

/// Name of the log file in its folder.
pub const FILE_NAME: &str = "terminal-duck.log";
/// Size at which the log starts a new file.
pub const MAX_BYTES: u64 = 1024 * 1024;
/// Old files kept besides the current one.
pub const KEEP: usize = 3;

/// The log file, open to add lines to it.
pub struct Log {
    path: PathBuf,
    max_bytes: u64,
    file: Mutex<Option<File>>,
}

impl Log {
    /// Opens (or creates) the log in `folder`.
    pub fn open(folder: &Path) -> io::Result<Self> {
        Self::with_limit(folder, MAX_BYTES)
    }

    /// The same, starting a new file at `max_bytes`.
    pub fn with_limit(folder: &Path, max_bytes: u64) -> io::Result<Self> {
        fs::create_dir_all(folder)?;
        let path = folder.join(FILE_NAME);
        let file = append(&path)?;
        Ok(Self {
            path,
            max_bytes,
            file: Mutex::new(Some(file)),
        })
    }

    /// Where the log is.
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Adds a line. `message` must already be clean (see `Redactor`).
    pub fn write(&self, at_ms: u64, level: Level, area: &str, code: &str, message: &str) {
        let mut file = self.file.lock().unwrap_or_else(PoisonError::into_inner);
        self.write_to(&mut file, at_ms, level, area, code, message);
    }

    /// The same, giving up if another thread is writing: for a panic, which
    /// may have happened while this thread held the file.
    pub fn try_write(&self, at_ms: u64, level: Level, area: &str, code: &str, message: &str) {
        let mut file = match self.file.try_lock() {
            Ok(file) => file,
            Err(TryLockError::Poisoned(poisoned)) => poisoned.into_inner(),
            Err(TryLockError::WouldBlock) => return,
        };
        self.write_to(&mut file, at_ms, level, area, code, message);
    }

    fn write_to(
        &self,
        file: &mut MutexGuard<'_, Option<File>>,
        at_ms: u64,
        level: Level,
        area: &str,
        code: &str,
        message: &str,
    ) {
        let line = format!(
            "{} {:<5} {area} {code} {message}\n",
            rfc3339(at_ms),
            level.label()
        );
        let full = file
            .as_ref()
            .and_then(|file| file.metadata().ok())
            .is_some_and(|meta| meta.len() + line.len() as u64 > self.max_bytes);
        if full {
            // Closed first: Windows does not rename a file that is open.
            **file = None;
            rotate(&self.path);
        }
        if file.is_none() {
            **file = append(&self.path).ok();
        }
        if let Some(file) = file.as_mut() {
            // A log that cannot be written must not stop the app.
            let _ = file.write_all(line.as_bytes());
        }
    }

    /// The last `count` lines, oldest first, from this file and the ones
    /// before it.
    pub fn tail(&self, count: usize) -> Vec<String> {
        let _held = self.file.lock().unwrap_or_else(PoisonError::into_inner);
        let mut lines = read_lines(&self.path);
        let mut number = 1;
        while lines.len() < count && number <= KEEP {
            let mut older = read_lines(&old(&self.path, number));
            older.append(&mut lines);
            lines = older;
            number += 1;
        }
        let skip = lines.len().saturating_sub(count);
        lines.split_off(skip)
    }

    /// Deletes the log and its old files, and starts an empty one.
    pub fn clear(&self) {
        let mut file = self.file.lock().unwrap_or_else(PoisonError::into_inner);
        *file = None;
        let _ = fs::remove_file(&self.path);
        for number in 1..=KEEP {
            let _ = fs::remove_file(old(&self.path, number));
        }
        *file = append(&self.path).ok();
    }
}

fn append(path: &Path) -> io::Result<File> {
    OpenOptions::new().create(true).append(true).open(path)
}

/// `terminal-duck.log` as old file `number`: `terminal-duck.2.log`.
fn old(path: &Path, number: usize) -> PathBuf {
    let stem = path
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or("terminal-duck");
    path.with_file_name(format!("{stem}.{number}.log"))
}

/// Moves every file one number up and the current one to `.1`.
fn rotate(path: &Path) {
    let _ = fs::remove_file(old(path, KEEP));
    for number in (1..KEEP).rev() {
        let _ = fs::rename(old(path, number), old(path, number + 1));
    }
    let _ = fs::rename(path, old(path, 1));
}

fn read_lines(path: &Path) -> Vec<String> {
    fs::read(path)
        .map(|bytes| {
            String::from_utf8_lossy(&bytes)
                .lines()
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_event_is_one_line_with_time_level_area_and_code() {
        let dir = tempfile::tempdir().unwrap();
        let log = Log::open(dir.path()).unwrap();
        log.write(
            1_798_155_637_123,
            Level::Error,
            "config",
            "unreadable",
            "falta un \"",
        );
        log.write(1_798_155_637_124, Level::Info, "app", "started", "listo");
        let text = fs::read_to_string(dir.path().join(FILE_NAME)).unwrap();
        assert_eq!(
            text,
            "2026-12-24T23:40:37.123Z ERROR config unreadable falta un \"\n\
             2026-12-24T23:40:37.124Z INFO  app started listo\n"
        );
    }

    #[test]
    fn a_full_log_moves_to_old_files_and_the_oldest_goes() {
        let dir = tempfile::tempdir().unwrap();
        let log = Log::with_limit(dir.path(), 100).unwrap();
        for n in 0..12 {
            log.write(
                0,
                Level::Warn,
                "perf",
                "slow",
                &format!("evento {n:02} {}", "x".repeat(20)),
            );
        }
        let names: Vec<String> = {
            let mut names: Vec<String> = fs::read_dir(dir.path())
                .unwrap()
                .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
                .collect();
            names.sort();
            names
        };
        assert_eq!(
            names,
            [
                "terminal-duck.1.log",
                "terminal-duck.2.log",
                "terminal-duck.3.log",
                "terminal-duck.log"
            ]
        );
        for name in &names {
            assert!(fs::metadata(dir.path().join(name)).unwrap().len() <= 100);
        }
        // The newest event is in the current file; the oldest are gone.
        let tail = log.tail(3);
        assert_eq!(tail.len(), 3);
        assert!(tail[2].contains("evento 11"));
        let all: String = names
            .iter()
            .map(|name| fs::read_to_string(dir.path().join(name)).unwrap())
            .collect();
        assert!(!all.contains("evento 00"));
    }

    #[test]
    fn the_tail_reaches_into_the_file_before() {
        let dir = tempfile::tempdir().unwrap();
        let log = Log::with_limit(dir.path(), 120).unwrap();
        for n in 0..3 {
            log.write(
                0,
                Level::Info,
                "a",
                "b",
                &format!("linea {n} {}", "y".repeat(40)),
            );
        }
        let tail = log.tail(3);
        assert_eq!(tail.len(), 3);
        assert!(tail[0].contains("linea 0"));
        assert!(tail[2].contains("linea 2"));
    }

    #[test]
    fn clearing_leaves_an_empty_log() {
        let dir = tempfile::tempdir().unwrap();
        let log = Log::with_limit(dir.path(), 60).unwrap();
        for _ in 0..4 {
            log.write(0, Level::Info, "a", "b", &"z".repeat(30));
        }
        log.clear();
        assert!(log.tail(10).is_empty());
        assert!(!dir.path().join("terminal-duck.1.log").exists());
        log.try_write(0, Level::Error, "a", "b", "otra vez");
        assert_eq!(log.tail(10).len(), 1);
    }
}
