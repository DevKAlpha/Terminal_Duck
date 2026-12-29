//! `terminal-duck://card/<board>/<card>`: how DuckBord asks to work on a card
//! here. `web-card` instead of `card` when it is its page in the browser: the
//! same board can be in both, and they are two.
//!
//! Any page can write such a link, so it only names things: two ids, checked
//! letter by letter. It cannot carry a command, a text or a path. The window
//! opens the project the user linked to that board, and types a command it
//! writes itself; nothing runs until the user presses Enter.
//!
//! The system starts the program again to deliver a link. That second one
//! leaves it in a folder where the first one looks, and ends.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};

/// What the links start with.
pub const SCHEME: &str = "terminal-duck:";

/// How long the terminal that is open has to take a link.
const TAKEN_WITHIN: Duration = Duration::from_millis(1500);
/// One left there longer is from another day: the user is not waiting for it.
const OLD: Duration = Duration::from_secs(60);

/// A card of a board, by the ids DuckBord gave them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CardLink {
    pub board: String,
    /// Its number (`12`), or its id.
    pub card: String,
    /// The board is the one of the browser.
    #[serde(default)]
    pub web: bool,
}

/// Whether `text` can be the id of a board or a card, and nothing else.
pub fn is_id(text: &str) -> bool {
    (1..=64).contains(&text.len())
        && text
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
        // Never something a program could read as an option.
        && !text.starts_with('-')
}

impl CardLink {
    /// The card a link names. `None` for anything that is not one.
    pub fn parse(link: &str) -> Option<Self> {
        let rest = link.strip_prefix(SCHEME)?;
        let (web, rest) = match rest.strip_prefix("//card/") {
            Some(rest) => (false, rest),
            None => (true, rest.strip_prefix("//web-card/")?),
        };
        let (board, card) = rest.strip_suffix('/').unwrap_or(rest).split_once('/')?;
        let link = Self {
            board: board.to_owned(),
            card: card.to_owned(),
            web,
        };
        link.is_valid().then_some(link)
    }

    fn is_valid(&self) -> bool {
        is_id(&self.board) && is_id(&self.card)
    }
}

/// The folder where links wait for the terminal that is open.
#[derive(Debug, Clone)]
pub struct Mailbox {
    folder: PathBuf,
}

impl Mailbox {
    /// The one inside `data`, the folder of the app's own data.
    pub fn open(data: &Path) -> io::Result<Self> {
        let folder = data.join("card-links");
        fs::create_dir_all(&folder)?;
        Ok(Self { folder })
    }

    pub fn folder(&self) -> &Path {
        &self.folder
    }

    fn file(&self) -> PathBuf {
        self.folder.join("card.json")
    }

    /// Leaves `link` there. A newer one takes the place of the last.
    pub fn leave(&self, link: &CardLink) -> io::Result<()> {
        let draft = self.folder.join(format!("card.{}.tmp", std::process::id()));
        fs::write(&draft, serde_json::to_string(link)?)?;
        fs::rename(&draft, self.file())
    }

    /// Takes the link that waits, if there is one. Only one terminal gets it.
    pub fn take(&self) -> Option<CardLink> {
        let mine = self
            .folder
            .join(format!("card.{}.taken", std::process::id()));
        fs::rename(self.file(), &mine).ok()?;
        let recent = fs::metadata(&mine)
            .and_then(|meta| meta.modified())
            .is_ok_and(|at| SystemTime::now().duration_since(at).unwrap_or_default() < OLD);
        let text = fs::read_to_string(&mine);
        let _ = fs::remove_file(&mine);
        // The folder is the user's own, but what comes from it is checked as
        // much as what comes from a page.
        serde_json::from_str::<CardLink>(&text.ok()?)
            .ok()
            .filter(|link| recent && link.is_valid())
    }

    /// Leaves `link` and says whether a terminal that is open took it.
    pub fn hand_over(&self, link: &CardLink) -> io::Result<bool> {
        self.leave(link)?;
        let until = SystemTime::now() + TAKEN_WITHIN;
        while SystemTime::now() < until {
            thread::sleep(Duration::from_millis(30));
            if !self.file().exists() {
                return Ok(true);
            }
        }
        Ok(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn link() -> CardLink {
        CardLink {
            board: "3f2a-1".into(),
            card: "12".into(),
            web: false,
        }
    }

    #[test]
    fn a_link_names_a_board_and_a_card() {
        assert_eq!(
            CardLink::parse("terminal-duck://card/3f2a-1/12"),
            Some(link())
        );
        assert_eq!(
            CardLink::parse("terminal-duck://web-card/3f2a-1/12"),
            Some(CardLink {
                web: true,
                ..link()
            })
        );
        // Browsers may end it with a slash.
        assert_eq!(
            CardLink::parse("terminal-duck://card/3f2a-1/12/"),
            Some(link())
        );
    }

    #[test]
    fn a_link_cannot_carry_anything_else() {
        for bad in [
            "terminal-duck://card/a",
            "terminal-duck://card//1",
            "terminal-duck://card/a/1/2",
            "terminal-duck://card/a/1?run=calc",
            "terminal-duck://card/a/1%20&&%20calc",
            "terminal-duck://card/a/1\" & calc",
            "terminal-duck://card/a/$(calc)",
            "terminal-duck://card/a/`calc`",
            "terminal-duck://card/../../x",
            "terminal-duck://card/a/--dangerous",
            "terminal-duck://run/a/1",
            "terminal-duck://web-card/a/$(calc)",
            "https://card/a/1",
            "",
        ] {
            assert_eq!(CardLink::parse(bad), None, "{bad}");
        }
        let long = "a".repeat(65);
        assert_eq!(
            CardLink::parse(&format!("terminal-duck://card/{long}/1")),
            None
        );
    }

    #[test]
    fn one_terminal_takes_the_link_once() {
        let data = tempfile::tempdir().unwrap();
        let box_ = Mailbox::open(data.path()).unwrap();
        assert_eq!(box_.take(), None);
        box_.leave(&link()).unwrap();
        assert_eq!(box_.take(), Some(link()));
        assert_eq!(box_.take(), None);
        assert_eq!(fs::read_dir(box_.folder()).unwrap().count(), 0);
    }

    #[test]
    fn the_folder_is_not_trusted_more_than_a_page() {
        let data = tempfile::tempdir().unwrap();
        let box_ = Mailbox::open(data.path()).unwrap();
        for bad in [
            r#"{"board":"a","card":"1\" & calc"}"#,
            r#"{"board":"a","card":"1","run":"calc"}"#,
            "{",
        ] {
            fs::write(box_.file(), bad).unwrap();
            assert_eq!(box_.take(), None, "{bad}");
        }
    }

    #[test]
    fn it_knows_whether_a_terminal_was_open() {
        let data = tempfile::tempdir().unwrap();
        let box_ = Mailbox::open(data.path()).unwrap();
        assert!(!box_.hand_over(&link()).unwrap());
        // Nobody was there: the window about to open takes it.
        assert_eq!(box_.take(), Some(link()));
        let other = box_.clone();
        let taking = thread::spawn(move || loop {
            if let Some(link) = other.take() {
                return link;
            }
            thread::sleep(Duration::from_millis(5));
        });
        assert!(box_.hand_over(&link()).unwrap());
        assert_eq!(taking.join().unwrap(), link());
    }
}
