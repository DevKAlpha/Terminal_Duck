//! The complete copies of boards: where they are kept, how they are written
//! and how they are found again.
//!
//! Each backup is kept in the project the agent works in
//! (`.duckbord/backups`, which never enters its repository) and in the data
//! folder of the person. A name chosen by an agent never becomes a path.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Deserialize;

use crate::handshake::{hex, random, sha256};

const PROJECT_FOLDER: &str = ".duckbord";
/// A bigger file is not a backup of DuckBord.
const FILE_MAX: u64 = 64 * 1024 * 1024;

/// The text of a backup as DuckBord made it.
#[derive(Debug, Clone, Deserialize)]
pub struct Copy {
    pub text: String,
    pub sha256: String,
}

/// Both texts of a backup. The private one has the keys of a team board, so
/// it is written only in the data folder of the person.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
    pub name: String,
    pub copy: Copy,
    pub private_copy: Option<Copy>,
}

/// A copy that is on disk and was read back from there.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Saved {
    pub path: PathBuf,
    pub sha256: String,
}

/// A backup that can be restored.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Found {
    pub name: String,
    pub bytes: u64,
    pub in_project: bool,
}

/// Where backups go. Either may be missing, never both when one is saved.
#[derive(Debug, Clone, Default)]
pub struct Folders {
    /// The folder of the project.
    pub project: Option<PathBuf>,
    /// DuckBord's folder in the data of the person.
    pub private: Option<PathBuf>,
}

/// Creates the folder `name` in `parent`, or uses the one that is there if it
/// is a real one: a link could take the backup somewhere else.
fn folder_in(parent: &Path, name: &str) -> io::Result<PathBuf> {
    let path = parent.join(name);
    match fs::create_dir(&path) {
        Err(error) if error.kind() != io::ErrorKind::AlreadyExists => return Err(error),
        _ => {}
    }
    real_folder(&path).then_some(path).ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("{name} is a link or not a folder"),
        )
    })
}

/// Links include Windows junctions, which anyone can make.
fn real_folder(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|data| data.is_dir() && !data.file_type().is_symlink())
}

impl Folders {
    pub fn here() -> Self {
        Self {
            project: crate::paths::project(),
            private: crate::paths::duckbord(),
        }
    }

    fn project_backups(project: &Path) -> io::Result<PathBuf> {
        let own = folder_in(project, PROJECT_FOLDER)?;
        // Boards never enter the repository of the project by accident.
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(own.join(".gitignore"))
        {
            Ok(mut file) => file.write_all(b"*\n")?,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
        folder_in(&own, "backups")
    }

    /// Writes `backup` everywhere it goes and checks every file. An error
    /// means that there is no complete backup, whatever was written.
    pub fn save(&self, backup: &Backup) -> io::Result<Vec<Saved>> {
        let name = file_name(&backup.name, SystemTime::now());
        let mut saved = Vec::new();
        if let Some(project) = &self.project {
            // A project that cannot be written to (someone else's, or on a
            // disk that is full) leaves the private copy.
            match Self::project_backups(project).and_then(|dir| write(&dir, &name, &backup.copy)) {
                Ok(copy) => saved.push(copy),
                Err(error) if self.private.is_none() => return Err(error),
                Err(_) => {}
            }
        }
        if let Some(private) = &self.private {
            fs::create_dir_all(private)?;
            let dir = folder_in(private, "backups")?;
            let copy = backup.private_copy.as_ref().unwrap_or(&backup.copy);
            saved.push(write(&dir, &name, copy)?);
        }
        if saved.is_empty() {
            return Err(io::Error::new(
                io::ErrorKind::NotFound,
                "there is no folder to keep it in",
            ));
        }
        Ok(saved)
    }

    /// The folders that exist, the private one first: its copies are whole.
    fn existing(&self) -> impl Iterator<Item = (PathBuf, bool)> + '_ {
        let private = self.private.iter().map(|dir| (dir.join("backups"), false));
        let project = self.project.iter().filter_map(|dir| {
            let own = dir.join(PROJECT_FOLDER);
            real_folder(&own).then(|| (own.join("backups"), true))
        });
        private.chain(project).filter(|(dir, _)| real_folder(dir))
    }

    /// Every backup there is, the newest first. The same one in both folders
    /// counts once.
    pub fn list(&self) -> Vec<Found> {
        let mut found: Vec<Found> = Vec::new();
        for (dir, in_project) in self.existing() {
            for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
                let Ok(name) = entry.file_name().into_string() else {
                    continue;
                };
                let Ok(data) = entry.metadata() else { continue };
                if !data.is_file() || !is_name(&name) {
                    continue;
                }
                match found.iter_mut().find(|other| other.name == name) {
                    Some(other) => other.in_project |= in_project,
                    None => found.push(Found {
                        name,
                        bytes: data.len(),
                        in_project,
                    }),
                }
            }
        }
        found.sort_by(|a, b| stamp_of(&b.name).cmp(stamp_of(&a.name)));
        found
    }

    /// The text of the backup called `name`, and whether it is one of the
    /// person's own. Anyone can leave a file in the folder of a project: it
    /// may come with a repository, or an agent may have written it.
    pub fn read(&self, name: &str) -> io::Result<(String, bool)> {
        let missing = || io::Error::from(io::ErrorKind::NotFound);
        if !is_name(name) {
            return Err(missing());
        }
        let (path, in_project) = self
            .existing()
            .map(|(dir, in_project)| (dir.join(name), in_project))
            .find(|(path, _)| fs::symlink_metadata(path).is_ok_and(|data| data.is_file()))
            .ok_or_else(missing)?;
        Ok((read(&path)?, !in_project))
    }
}

fn read(path: &Path) -> io::Result<String> {
    let mut text = String::new();
    let size = File::open(path)?
        .take(FILE_MAX + 1)
        .read_to_string(&mut text)?;
    if size as u64 > FILE_MAX {
        return Err(io::ErrorKind::FileTooLarge.into());
    }
    Ok(text)
}

/// Writes one copy and reads it back: what counts is what is on the disk.
fn write(dir: &Path, name: &str, copy: &Copy) -> io::Result<Saved> {
    let path = dir.join(name);
    let mut options = OpenOptions::new();
    // Never over another file, nor through a link with that name.
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(&path)?;
    file.write_all(copy.text.as_bytes())?;
    file.sync_all()?;
    drop(file);
    let hash = sha256(read(&path)?.as_bytes());
    if hash != copy.sha256 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "the copy on the disk is not equal to the board",
        ));
    }
    Ok(Saved { path, sha256: hash })
}

/// `web-20261223-154210-1a2b.json`: safe on every system, and never taken.
fn file_name(board: &str, now: SystemTime) -> String {
    let mut slug = String::new();
    for c in board.chars().take(40) {
        if c.is_ascii_alphanumeric() {
            slug.push(c.to_ascii_lowercase());
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    let slug = slug.trim_end_matches('-');
    let slug = if slug.is_empty() { "board" } else { slug };
    format!("{slug}-{}-{}.json", stamp(now), &hex(&random())[..4])
}

/// Whether `name` is one of `file_name`: no folders, no other kind of file.
fn is_name(name: &str) -> bool {
    name.len() <= 80
        && name.strip_suffix(".json").is_some_and(|name| {
            !name.is_empty()
                && name
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
        })
}

/// The date in a name, to sort by.
fn stamp_of(name: &str) -> &str {
    let end = name.len().saturating_sub("-1a2b.json".len());
    name.get(end.saturating_sub("20261223-154210".len())..end)
        .unwrap_or_default()
}

/// The date and time in UTC, as `20261223-154210`.
fn stamp(now: SystemTime) -> String {
    let seconds = now
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_secs());
    // Days to a date: http://howardhinnant.github.io/date_algorithms.html
    let days = seconds / 86_400 + 719_468;
    let era = days / 146_097;
    let day_of_era = days % 146_097;
    let year_of_era =
        (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let shifted = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * shifted + 2) / 5 + 1;
    let month = if shifted < 10 {
        shifted + 3
    } else {
        shifted - 9
    };
    let year = year_of_era + era * 400 + u64::from(month <= 2);
    let time = seconds % 86_400;
    format!(
        "{year:04}{month:02}{day:02}-{:02}{:02}{:02}",
        time / 3_600,
        time / 60 % 60,
        time % 60
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    struct Temp(PathBuf);
    impl Temp {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!("duckbord-{}", &hex(&random())[..12]));
            fs::create_dir_all(path.join("project")).unwrap();
            Self(path)
        }
        fn folders(&self) -> Folders {
            Folders {
                project: Some(self.0.join("project")),
                private: Some(self.0.join("data")),
            }
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn copy(text: &str) -> Copy {
        Copy {
            text: text.into(),
            sha256: sha256(text.as_bytes()),
        }
    }

    fn backup(name: &str) -> Backup {
        Backup {
            name: name.into(),
            copy: copy("{\"shared\":1}"),
            private_copy: Some(copy("{\"keys\":1}")),
        }
    }

    #[test]
    fn a_backup_is_in_both_folders_and_its_keys_only_in_the_private_one() {
        let temp = Temp::new();
        let folders = temp.folders();
        let saved = folders.save(&backup("Mi tablero ñ")).unwrap();
        assert_eq!(saved.len(), 2);
        assert!(saved[0]
            .path
            .starts_with(temp.0.join("project/.duckbord/backups")));
        assert_eq!(
            fs::read_to_string(&saved[0].path).unwrap(),
            "{\"shared\":1}"
        );
        assert_eq!(fs::read_to_string(&saved[1].path).unwrap(), "{\"keys\":1}");
        let ignore = temp.0.join("project/.duckbord/.gitignore");
        assert_eq!(fs::read_to_string(ignore).unwrap(), "*\n");

        let list = folders.list();
        assert_eq!(list.len(), 1);
        assert!(list[0].in_project && list[0].name.starts_with("mi-tablero-"));
        let own = ("{\"keys\":1}".to_owned(), true);
        assert_eq!(folders.read(&list[0].name).unwrap(), own);
        // Only in the project: anyone could have left it there.
        fs::remove_file(&saved[1].path).unwrap();
        let other = ("{\"shared\":1}".to_owned(), false);
        assert_eq!(folders.read(&list[0].name).unwrap(), other);
    }

    #[test]
    fn a_copy_that_is_not_the_board_is_an_error() {
        let temp = Temp::new();
        let mut wrong = backup("x");
        wrong.private_copy = Some(Copy {
            text: "other".into(),
            ..copy("x")
        });
        assert!(temp.folders().save(&wrong).is_err());
        assert!(Folders::default().save(&backup("x")).is_err());
    }

    #[test]
    fn a_name_never_becomes_a_path() {
        let temp = Temp::new();
        fs::write(temp.0.join("secret.json"), "secret").unwrap();
        let folders = temp.folders();
        folders.save(&backup("../../secret")).unwrap();
        for name in [
            "../secret.json",
            "..\\..\\secret.json",
            "C:\\secret.json",
            "/etc/passwd",
            "secret.json:stream",
            ".json",
            "SECRET.JSON",
            "",
        ] {
            assert!(!is_name(name), "{name}");
            assert!(folders.read(name).is_err(), "{name}");
        }
        for name in ["../../x", "CON", "", "ñ", "a/b\\c:d", &"x".repeat(500)] {
            assert!(is_name(&file_name(name, UNIX_EPOCH)), "{name}");
        }
    }

    #[test]
    fn a_link_does_not_take_the_backup_elsewhere() {
        let temp = Temp::new();
        let elsewhere = temp.0.join("elsewhere");
        fs::create_dir(&elsewhere).unwrap();
        let link = temp.0.join("project").join(".duckbord");
        #[cfg(unix)]
        std::os::unix::fs::symlink(&elsewhere, &link).unwrap();
        // A junction, which needs no special rights.
        #[cfg(windows)]
        assert!(std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J"])
            .args([&link, &elsewhere])
            .output()
            .unwrap()
            .status
            .success());
        let saved = temp.folders().save(&backup("x")).unwrap();
        assert_eq!(saved.len(), 1, "only the private copy");
        assert_eq!(fs::read_dir(&elsewhere).unwrap().count(), 0);
        // Without the private folder there is no backup at all.
        let only = Folders {
            private: None,
            ..temp.folders()
        };
        assert!(only.save(&backup("x")).is_err());
    }

    #[test]
    fn dates_are_right() {
        let at = |seconds| stamp(UNIX_EPOCH + Duration::from_secs(seconds));
        assert_eq!(at(0), "19700101-000000");
        assert_eq!(at(951_827_696), "20000229-123456");
        assert_eq!(at(1_798_040_530), "20261223-154210");
        assert_eq!(stamp_of("a-b-20261223-154210-1a2b.json"), "20261223-154210");
    }
}
