//! What was open when the app last closed, to bring it back as it was.
//!
//! The projects and the terminals kept in them live in `workspace.json`.
//! This file holds the rest of a run: every tab in its order (those outside
//! projects too), which one was on screen, the split, the folder each
//! terminal was last in, what ran in it and the text on its screen. Screen
//! text can hold secrets, so the file is in the data folder of this
//! machine, which does not follow the account to other computers.
//!
//! Processes do not come back: a closed shell and everything in it is gone.
//! The app shows what was there and offers to start it again.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::{data_dir, ConfigError};

/// Lines of screen text kept per terminal.
pub const MAX_SCREEN_LINES: usize = 5000;
/// Characters of screen text kept per terminal, for lines that are very long.
const MAX_SCREEN_CHARS: usize = 1024 * 1024;
/// More tabs than anyone keeps open: the rest are not saved.
const MAX_TABS: usize = 200;
/// Longer than any name, command or path worth keeping.
const MAX_TEXT: usize = 4096;

/// Everything about the last run that is brought back.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Session {
    /// When it was written, in milliseconds since 1970.
    pub saved_at: u64,
    /// The tabs, in the order they had.
    pub tabs: Vec<SessionTab>,
    /// The group on screen: a project or a set by its id, `None` for the
    /// terminals outside projects.
    pub group: Option<String>,
    /// The tab on screen, by its place in `tabs`.
    pub active: Option<usize>,
    /// Two tabs side by side, by their place in `tabs`.
    pub split: Option<[usize; 2]>,
    /// The tab each group showed last, by group id (`""` outside projects).
    pub last_active: BTreeMap<String, usize>,
}

/// One tab as it was.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SessionTab {
    pub title: String,
    /// Whether `title` is a name the user chose (see `SavedTerminal::named`).
    pub named: Option<bool>,
    pub shell_id: String,
    pub project_id: Option<String>,
    pub set_id: Option<String>,
    /// The command it was opened with (an agent, a connection).
    pub command: Option<String>,
    /// One-off work, such as an install.
    pub transient: bool,
    /// The folder the user kept for it in its project, on closing the app
    /// once (see `SavedTerminal::folder`).
    pub kept: Option<String>,
    /// The folder its shell was last in. The app writes it from what the
    /// shell reported, not from what the window sends.
    pub folder: Option<String>,
    /// The command that was running, to offer it again. Never run by itself.
    pub running: Option<String>,
    /// The AI agent that was in the foreground, to take it back to its
    /// conversation.
    pub agent: Option<SessionAgent>,
    /// The text that was on its screen, oldest line first.
    pub screen: Option<String>,
}

/// An AI agent that was running in a tab.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SessionAgent {
    /// Its program: `claude`, `codex`…
    pub program: String,
    /// Its conversation, when the agent names it (Claude Code).
    pub conversation: Option<String>,
}

/// Where the session is saved on this system.
pub fn session_path() -> Option<PathBuf> {
    Some(data_dir()?.join("session.json"))
}

impl Session {
    /// Reads the file at `path`. A missing or broken file is no session:
    /// the app then opens as it does the first time.
    pub fn load(path: &Path) -> Result<Option<Self>, ConfigError> {
        if !path.exists() {
            return Ok(None);
        }
        let text = fs::read_to_string(path)?;
        let session = serde_json::from_str::<Self>(&text).map_err(ConfigError::Session)?;
        Ok(Some(session.trimmed()))
    }

    /// Writes the file at `path` in one step, through a temporary file, so
    /// a crash in the middle leaves the last complete one.
    pub fn save(&self, path: &Path) -> Result<(), ConfigError> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        let text = serde_json::to_string(self).map_err(ConfigError::Session)?;
        let temporary = path.with_extension("json.tmp");
        fs::write(&temporary, text)?;
        fs::rename(&temporary, path)?;
        Ok(())
    }

    /// The same session within the limits: so many tabs, so much text, and
    /// places in `tabs` that exist.
    pub fn trimmed(mut self) -> Self {
        self.tabs.truncate(MAX_TABS);
        for tab in &mut self.tabs {
            tab.title = cut(&tab.title);
            tab.command = tab.command.as_deref().map(cut);
            tab.folder = tab.folder.as_deref().map(cut);
            tab.kept = tab.kept.as_deref().map(cut);
            tab.running = tab.running.as_deref().map(cut);
            tab.screen = tab.screen.as_deref().map(last_lines);
            if let Some(agent) = &mut tab.agent {
                agent.program = cut(&agent.program);
                agent.conversation = agent.conversation.as_deref().map(cut);
            }
        }
        let count = self.tabs.len();
        self.active = self.active.filter(|&index| index < count);
        self.split = self
            .split
            .filter(|&[left, right]| left < count && right < count && left != right);
        self.last_active.retain(|_, index| *index < count);
        self
    }

    /// The same session without the text of the screens.
    pub fn without_screens(mut self) -> Self {
        for tab in &mut self.tabs {
            tab.screen = None;
        }
        self
    }

    /// The folders the terminals were last in, and those kept for them. A
    /// terminal may start again in one of them, as in a folder the user kept.
    pub fn folders(&self) -> impl Iterator<Item = &str> {
        self.tabs
            .iter()
            .flat_map(|tab| [tab.folder.as_deref(), tab.kept.as_deref()])
            .flatten()
    }
}

/// `text` cut to `MAX_TEXT` characters.
fn cut(text: &str) -> String {
    text.chars().take(MAX_TEXT).collect()
}

/// The last lines of `screen`, within both limits.
fn last_lines(screen: &str) -> String {
    let lines: Vec<&str> = screen.lines().collect();
    let mut kept = lines[lines.len().saturating_sub(MAX_SCREEN_LINES)..].join("\n");
    if kept.len() > MAX_SCREEN_CHARS {
        let mut start = kept.len() - MAX_SCREEN_CHARS;
        while !kept.is_char_boundary(start) {
            start += 1;
        }
        // From the start of a line, not the middle of one.
        let line = kept[start..].find('\n').map_or(start, |at| start + at + 1);
        kept = kept[line..].to_owned();
    }
    kept
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tab(title: &str) -> SessionTab {
        SessionTab {
            title: title.to_owned(),
            shell_id: "pwsh".to_owned(),
            ..SessionTab::default()
        }
    }

    #[test]
    fn a_missing_file_is_no_session() {
        let folder = tempfile::tempdir().unwrap();
        assert_eq!(
            Session::load(&folder.path().join("session.json")).unwrap(),
            None
        );
    }

    #[test]
    fn saves_and_loads_the_same_session() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("data").join("session.json");
        let session = Session {
            saved_at: 1_700_000_000_000,
            tabs: vec![
                SessionTab {
                    project_id: Some("p1".to_owned()),
                    folder: Some(r"C:\work\src".to_owned()),
                    running: Some("npm run dev".to_owned()),
                    screen: Some("PS C:\\work> npm run dev\nready".to_owned()),
                    ..tab("dev")
                },
                SessionTab {
                    agent: Some(SessionAgent {
                        program: "claude".to_owned(),
                        conversation: Some("0f3c2a1e-9b8d-4c7e-a6f5-1d2e3c4b5a69".to_owned()),
                    }),
                    ..tab("Claude Code")
                },
            ],
            group: Some("p1".to_owned()),
            active: Some(1),
            split: Some([0, 1]),
            last_active: BTreeMap::from([("p1".to_owned(), 1)]),
        };
        session.save(&path).unwrap();
        assert_eq!(Session::load(&path).unwrap(), Some(session));
        // Nothing is left halfway.
        assert!(!path.with_extension("json.tmp").exists());
    }

    #[test]
    fn a_broken_file_is_an_error_and_fields_can_be_missing() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("session.json");
        fs::write(&path, "{ not json").unwrap();
        assert!(Session::load(&path).is_err());
        fs::write(&path, r#"{"tabs":[{"title":"a"}]}"#).unwrap();
        let session = Session::load(&path).unwrap().unwrap();
        assert_eq!(session.tabs[0].title, "a");
        assert_eq!(session.tabs[0].shell_id, "");
        assert_eq!(session.active, None);
    }

    #[test]
    fn keeps_the_last_lines_of_a_screen() {
        let screen: Vec<String> = (1..=MAX_SCREEN_LINES + 10).map(|n| n.to_string()).collect();
        let session = Session {
            tabs: vec![SessionTab {
                screen: Some(screen.join("\n")),
                ..tab("a")
            }],
            ..Session::default()
        }
        .trimmed();
        let kept = session.tabs[0].screen.as_deref().unwrap();
        assert_eq!(kept.lines().count(), MAX_SCREEN_LINES);
        assert!(kept.starts_with("11\n"));
        assert!(kept.ends_with(&(MAX_SCREEN_LINES + 10).to_string()));
    }

    #[test]
    fn keeps_a_screen_of_long_lines_within_its_size() {
        let line = "é".repeat(3000);
        let screen = vec![line.as_str(); 400].join("\n");
        let kept = last_lines(&screen);
        assert!(kept.len() <= MAX_SCREEN_CHARS);
        // Whole lines only.
        assert!(kept.lines().all(|kept| kept == line));
    }

    #[test]
    fn places_that_do_not_exist_are_dropped() {
        let session = Session {
            tabs: vec![tab("a"), tab("b")],
            active: Some(2),
            split: Some([0, 5]),
            last_active: BTreeMap::from([("".to_owned(), 1), ("p".to_owned(), 9)]),
            ..Session::default()
        }
        .trimmed();
        assert_eq!(session.active, None);
        assert_eq!(session.split, None);
        assert_eq!(session.last_active, BTreeMap::from([("".to_owned(), 1)]));
        let same = Session {
            tabs: vec![tab("a"), tab("b")],
            split: Some([1, 1]),
            ..Session::default()
        }
        .trimmed();
        assert_eq!(same.split, None);
    }

    #[test]
    fn long_text_and_too_many_tabs_are_cut() {
        let session = Session {
            tabs: vec![
                SessionTab {
                    running: Some("x".repeat(MAX_TEXT + 5)),
                    ..tab("a")
                };
                MAX_TABS + 3
            ],
            ..Session::default()
        }
        .trimmed();
        assert_eq!(session.tabs.len(), MAX_TABS);
        assert_eq!(session.tabs[0].running.as_ref().unwrap().len(), MAX_TEXT);
    }

    #[test]
    fn screens_can_be_left_out_and_folders_listed() {
        let session = Session {
            tabs: vec![
                SessionTab {
                    folder: Some(r"C:\a".to_owned()),
                    screen: Some("text".to_owned()),
                    ..tab("a")
                },
                SessionTab {
                    kept: Some(r"C:\b".to_owned()),
                    ..tab("b")
                },
                tab("c"),
            ],
            ..Session::default()
        };
        assert_eq!(
            session.folders().collect::<Vec<_>>(),
            vec![r"C:\a", r"C:\b"]
        );
        assert_eq!(session.without_screens().tabs[0].screen, None);
    }
}
