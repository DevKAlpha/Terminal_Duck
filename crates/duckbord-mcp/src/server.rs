//! What each tool does: most go to DuckBord as they are; the ones about
//! backups take their steps here, because they need the disk.

use std::sync::{Arc, RwLock};

use serde_json::{json, Map, Value};

use crate::backup::{Backup, Folders};
use crate::catalog::Catalog;
use crate::desktop::Desktop;
use crate::link::{Answer, Kind};
use crate::project;
use crate::web::Web;

/// What an agent reads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reply {
    pub text: String,
    pub failed: bool,
}

impl From<Answer> for Reply {
    fn from(answer: Answer) -> Self {
        Self {
            text: clean(&answer.text),
            failed: !answer.ok,
        }
    }
}

fn done(text: impl Into<String>) -> Reply {
    Reply {
        text: text.into(),
        failed: false,
    }
}

fn failed(text: impl Into<String>) -> Reply {
    Reply {
        text: text.into(),
        failed: true,
    }
}

/// Text that came from boards, without the characters that give orders to a
/// terminal (Escape and its kind), hide what is written or write what nobody
/// sees but an agent reads (the "tags" of Unicode).
pub fn clean(text: &str) -> String {
    text.chars()
        .filter(|&c| {
            c == '\n'
                || c == '\t'
                || !(c.is_control()
                    || matches!(c, '\u{61c}' | '\u{180e}' | '\u{200b}' | '\u{200e}' | '\u{200f}' | '\u{2028}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{feff}' | '\u{e0000}'..='\u{e0fff}'))
        })
        .collect()
}

/// Whoever answers for a board.
pub trait Place: Send + Sync {
    fn call(&self, agent: &str, kind: Kind, name: &str, args: &Value) -> Answer;
}

impl Place for Desktop {
    fn call(&self, agent: &str, kind: Kind, name: &str, args: &Value) -> Answer {
        Desktop::call(self, agent, kind, name, args)
    }
}

impl Place for Web {
    fn call(&self, agent: &str, kind: Kind, name: &str, args: &Value) -> Answer {
        Web::call(self, agent, kind, name, args)
    }
}

pub struct Server {
    catalog: RwLock<Arc<Catalog>>,
    desktop: Desktop,
    web: Web,
    folders: Folders,
}

impl Default for Server {
    fn default() -> Self {
        Self {
            catalog: RwLock::new(Arc::new(Catalog::own())),
            desktop: Desktop::default(),
            web: Web::default(),
            folders: Folders::here(),
        }
    }
}

/// What an agent reads in a project with this `link`.
fn instructions(catalog: &Catalog, link: Option<&project::Link>) -> String {
    let mut text = catalog.instructions.clone();
    if let Some(link) = link {
        text.push_str(
            "\n- The person linked this project to a board: leave \"board\" out to use it.",
        );
        if link.track && !catalog.tracking.is_empty() {
            text.push('\n');
            text.push_str(&catalog.tracking);
        }
    }
    text
}

impl Server {
    pub fn catalog(&self) -> Arc<Catalog> {
        self.catalog
            .read()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    /// What an agent reads before anything else.
    pub fn instructions(&self) -> String {
        instructions(&self.catalog(), project::link().as_ref())
    }

    /// Runs the tool `name` for `agent`. `None` when there is no such tool.
    /// The second value says whether the tools changed on the way.
    pub fn run(&self, agent: &str, name: &str, args: Map<String, Value>) -> Option<(Reply, bool)> {
        let catalog = self.catalog();
        let tool = catalog.tool(name)?;
        let mut args = args;
        let mut place = args.remove("place");
        // No board named: the one of the project.
        if tool.takes("board") && matches!(args.get("board"), None | Some(Value::Null)) {
            args.remove("board");
            if let Some(link) = project::link() {
                args.insert("board".into(), json!(link.board));
                if link.web && place.is_none() {
                    place = Some(json!("web"));
                }
            }
        }
        // Asked with no place: the boards of the browser too.
        let everywhere = name == "boards_list" && place.is_none();
        let place: &dyn Place = match place.as_ref().map(Value::as_str) {
            None | Some(Some("desktop")) => &self.desktop,
            Some(Some("web")) => &self.web,
            _ => return Some((failed("\"place\" is \"desktop\" or \"web\"."), false)),
        };
        let reply = if tool.server {
            self.local(&catalog, place, agent, name, &args)
        } else {
            let mut reply: Reply = place
                .call(agent, Kind::Tool, name, &Value::Object(args))
                .into();
            if everywhere {
                self.add_web_boards(agent, &mut reply);
            }
            reply
        };
        Some((reply, self.renew_catalog(&catalog)))
    }

    /// The boards of the browser too, when it is open: they are others.
    fn add_web_boards(&self, agent: &str, reply: &mut Reply) {
        if self.web.is_open(agent) {
            let web = self.web.call(agent, Kind::Tool, "boards_list", &json!({}));
            if web.ok {
                reply.failed = false;
                reply.text = format!(
                    "In the desktop app:\n{}\nIn the browser (place: \"web\"):\n{}",
                    reply.text,
                    clean(&web.text)
                );
            }
        }
    }

    /// Uses the catalog of the DuckBord that answered, if it is another one.
    fn renew_catalog(&self, now: &Catalog) -> bool {
        let other = self
            .desktop
            .other_catalog(&now.hash)
            .and_then(|text| Catalog::read(&text));
        let Some(other) = other.filter(|other| other.hash != now.hash) else {
            return false;
        };
        *self
            .catalog
            .write()
            .unwrap_or_else(|error| error.into_inner()) = Arc::new(other);
        true
    }

    fn local(
        &self,
        catalog: &Catalog,
        place: &dyn Place,
        agent: &str,
        name: &str,
        args: &Map<String, Value>,
    ) -> Reply {
        let text = |key: &str| args.get(key).and_then(Value::as_str);
        match name {
            "duckbord_guide" => done(catalog.guide(text("topic"))),
            "backups_list" => self.backups(),
            "board_backup" => back_up(&self.folders, place, agent, text("board")),
            "board_restore" => restore(&self.folders, place, agent, text("backup")),
            "board_delete_request" => request(&self.folders, place, agent, text("board"), "delete"),
            "board_archive_request" => {
                request(&self.folders, place, agent, text("board"), "archive")
            }
            _ => failed("This DuckBord is newer than its MCP server. Update Terminal_Duck."),
        }
    }

    fn backups(&self) -> Reply {
        /// More would only fill the agent's memory.
        const SHOWN: usize = 50;
        let found = self.folders.list();
        if found.is_empty() {
            return done("There are no backups yet.");
        }
        let lines: Vec<String> = found
            .iter()
            .take(SHOWN)
            .map(|backup| {
                format!(
                    "- {} ({} KB{})",
                    backup.name,
                    backup.bytes.div_ceil(1024),
                    if backup.in_project {
                        ", in this project"
                    } else {
                        ""
                    }
                )
            })
            .collect();
        done(format!(
            "{} backups, the newest first (the names have the date and time, UTC):\n{}",
            found.len(),
            lines.join("\n")
        ))
    }
}

/// The arguments of a step about a board.
fn about(board: Option<&str>) -> Map<String, Value> {
    board
        .map(|board| ("board".to_owned(), json!(board)))
        .into_iter()
        .collect()
}

fn back_up(folders: &Folders, place: &dyn Place, agent: &str, board: Option<&str>) -> Reply {
    let answer = place.call(agent, Kind::Step, "backup", &Value::Object(about(board)));
    if !answer.ok {
        return answer.into();
    }
    let Ok(backup) = serde_json::from_value::<Backup>(answer.data) else {
        return failed("DuckBord sent a backup that cannot be read. Update Terminal_Duck.");
    };
    match folders.save(&backup) {
        Ok(saved) => done(format!(
            "Backup of \"{}\" saved and checked:\n{}",
            clean(&backup.name),
            saved
                .iter()
                .map(|copy| format!("- {}", copy.path.display()))
                .collect::<Vec<_>>()
                .join("\n")
        )),
        Err(error) => failed(format!("The backup could not be saved: {error}.")),
    }
}

fn restore(folders: &Folders, place: &dyn Place, agent: &str, name: Option<&str>) -> Reply {
    let Some(name) = name else {
        return failed("\"backup\" is the name of a file shown by backups_list.");
    };
    match folders.read(name) {
        Ok((text, own)) => {
            let args = json!({ "text": text, "own": own });
            place.call(agent, Kind::Step, "restore", &args).into()
        }
        Err(_) => failed("There is no backup with that name. backups_list shows them."),
    }
}

/// Backs the board up and asks the person. DuckBord checks that what is on the
/// disk is the board as it is, and only the person's click does the rest: this
/// program has no way to delete or archive.
fn request(
    folders: &Folders,
    place: &dyn Place,
    agent: &str,
    board: Option<&str>,
    kind: &str,
) -> Reply {
    let mut args = about(board);
    args.insert("kind".into(), json!(kind));
    let answer = place.call(agent, Kind::Step, "prepare", &Value::Object(args));
    let Some(ticket) = answer.data["ticket"].as_str().filter(|_| answer.ok) else {
        // It says why there is nothing to ask, or that it was asked already.
        return answer.into();
    };
    let ticket = ticket.to_owned();
    let Ok(backup) = serde_json::from_value::<Backup>(answer.data) else {
        return failed(
            "Nothing was asked: DuckBord sent a backup that cannot be read. Update Terminal_Duck.",
        );
    };
    let saved = match folders.save(&backup) {
        Ok(saved) => saved,
        Err(error) => {
            return failed(format!(
                "Nothing was asked and the board stays: its backup could not be saved ({error})."
            ))
        }
    };
    let saved: Vec<Value> = saved
        .iter()
        .map(|copy| json!({ "path": copy.path.display().to_string(), "sha256": copy.sha256 }))
        .collect();
    place
        .call(
            agent,
            Kind::Step,
            "ask",
            &json!({ "ticket": ticket, "saved": saved }),
        )
        .into()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::handshake::{hex, random, sha256};
    use std::path::PathBuf;
    use std::sync::Mutex;

    #[test]
    fn the_board_is_kept_up_to_date_only_where_the_person_wants() {
        let catalog = Catalog::own();
        let link = |track| project::Link {
            board: "b".into(),
            web: false,
            track,
        };
        let with = |link: Option<&project::Link>| instructions(&catalog, link);
        assert_eq!(with(None), catalog.instructions);
        assert!(with(Some(&link(false))).contains("leave \"board\" out"));
        assert!(!with(Some(&link(false))).contains(&catalog.tracking));
        let all = with(Some(&link(true)));
        assert!(all.contains(&catalog.tracking));
        // Claude Code cuts them there.
        assert!(all.chars().count() < 4_096);
    }

    /// A DuckBord that remembers what it was asked.
    struct Fake {
        calls: Mutex<Vec<(Kind, String, Value)>>,
        hash: String,
    }

    impl Fake {
        fn new(text: &str) -> Self {
            Self {
                calls: Mutex::default(),
                hash: sha256(text.as_bytes()),
            }
        }
        fn asked(&self) -> Vec<String> {
            self.calls
                .lock()
                .unwrap()
                .iter()
                .map(|c| c.1.clone())
                .collect()
        }
    }

    impl Place for Fake {
        fn call(&self, _: &str, kind: Kind, name: &str, args: &Value) -> Answer {
            self.calls
                .lock()
                .unwrap()
                .push((kind, name.into(), args.clone()));
            Answer {
                ok: true,
                text: format!("{name} done"),
                data: if name == "prepare" {
                    json!({
                        "ticket": "t",
                        "name": "Web",
                        "copy": { "text": "board", "sha256": self.hash },
                        "privateCopy": null,
                    })
                } else {
                    Value::Null
                },
            }
        }
    }

    struct Temp(PathBuf);
    impl Temp {
        fn new() -> Self {
            Self(std::env::temp_dir().join(format!("duckbord-{}", &hex(&random())[..12])))
        }
        fn folders(&self) -> Folders {
            Folders {
                project: None,
                private: Some(self.0.clone()),
            }
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn the_person_is_asked_only_after_a_backup_that_is_right() {
        let temp = Temp::new();
        let duckbord = Fake::new("board");
        let reply = request(&temp.folders(), &duckbord, "a", Some("Web"), "delete");
        assert_eq!(reply, done("ask done"));
        let calls = duckbord.calls.lock().unwrap();
        assert_eq!(calls[0].2, json!({ "board": "Web", "kind": "delete" }));
        let saved = &calls[1].2["saved"][0];
        assert_eq!(saved["sha256"], json!(sha256(b"board")));
        let path = saved["path"].as_str().unwrap();
        assert_eq!(std::fs::read_to_string(path).unwrap(), "board");
    }

    #[test]
    fn without_a_backup_nobody_is_asked() {
        let temp = Temp::new();
        let damaged = Fake::new("another board");
        let reply = request(&temp.folders(), &damaged, "a", None, "delete");
        assert!(reply.failed);
        assert_eq!(damaged.asked(), ["prepare"]);
        let nowhere = Fake::new("board");
        assert!(request(&Folders::default(), &nowhere, "a", None, "delete").failed);
        assert_eq!(nowhere.asked(), ["prepare"]);
    }

    #[test]
    fn an_agent_can_only_name_the_tools_of_the_catalog() {
        let server = Server::default();
        for name in ["prepare", "ask", "restore", "backup", "catalog", ""] {
            assert!(server.run("a", name, Map::new()).is_none(), "{name}");
        }
    }

    #[test]
    fn a_board_cannot_give_orders_to_the_terminal() {
        let text = "a\u{1b}]52;c;eA==\u{7}b\u{9b}31m\r\n\tc\u{202e}d";
        assert_eq!(clean(text), "a]52;c;eA==b31m\n\tcd");
        // Orders that a person does not see on the card.
        assert_eq!(clean("ok\u{e0064}\u{e0065}\u{e006c}\u{2028}"), "ok");
    }
}
