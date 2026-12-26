//! DuckBord, the Kanban app of the same author, inside the terminal.
//!
//! `duckbord-mcp` does the talking: it is the same library behind the
//! `duckbord` program that agents and people use from any terminal. Here is
//! what the window needs: the boards, one of them as it is now, and the
//! links of DuckBord that open a card in the terminal ([`card_link`]).

pub mod card_link;
mod pick;

use duckbord_mcp::config::Web as WebConfig;
use duckbord_mcp::desktop::Desktop;
use duckbord_mcp::link::{Answer, Kind};
use duckbord_mcp::web::Web;
use serde_json::{json, Value};

/// How DuckBord knows this program.
const NAME: &str = "Terminal_Duck";

/// The boards of the user: those of the app, and those of the browser.
#[derive(Default)]
pub struct Boards {
    desktop: Desktop,
    web: Web,
}

impl Boards {
    fn call(&self, web: bool, kind: Kind, name: &str, args: &Value) -> Answer {
        if web {
            self.web.call(NAME, kind, name, args)
        } else {
            self.desktop.call(NAME, kind, name, args)
        }
    }

    /// The list of boards and, with `board`, its columns and cards. `None`
    /// when DuckBord is closed, unless it may be started (`start`). `ours` is
    /// the board of a folder with the GitHub repositories `repos`, if any.
    pub fn view(
        &self,
        board: Option<&str>,
        web: bool,
        start: bool,
        repos: &[String],
    ) -> Result<Option<Value>, String> {
        let open = || {
            if web {
                self.web.is_open(NAME)
            } else {
                self.desktop.is_open(NAME)
            }
        };
        if !start && !open() {
            return Ok(None);
        }
        let mut view = self.ask_view(board, web)?;
        view["ours"] = json!(pick::board_for(&view, repos));
        Ok(Some(view))
    }

    fn ask_view(&self, board: Option<&str>, web: bool) -> Result<Value, String> {
        let answer = self.call(web, Kind::Step, "view", &at(board));
        answer.ok.then_some(answer.data).ok_or(answer.text)
    }

    /// A request of DuckBord's own page, shown in the panel, and its answer.
    /// `None` when DuckBord is closed: it is not started for this.
    pub fn page(&self, request: &Value) -> Option<Result<Value, String>> {
        let answer = self.desktop.page(NAME, request)?;
        Some(answer.ok.then_some(answer.data).ok_or(answer.text))
    }

    /// Brings DuckBord to the front: the app, or the page in the browser. It
    /// opens at `board`, the one linked to the project; else at the one with
    /// its GitHub repositories, `repos`; else at its main screen.
    pub fn show(&self, board: Option<&str>, web: bool, repos: &[String]) -> Result<(), String> {
        let find = || -> Result<Option<String>, String> {
            let view = self.ask_view(None, web)?;
            let linked = board.filter(|id| pick::has(&view, id));
            Ok(linked
                .or_else(|| pick::board_for(&view, repos))
                .map(str::to_owned))
        };
        let open = |board: Option<&str>| {
            let answer = self.call(web, Kind::Tool, "app_open", &at(board));
            answer.ok.then_some(()).ok_or(answer.text)
        };
        if !web {
            return open(find()?.as_deref());
        }
        // A page cannot bring its browser to the front, and an address can.
        // It also works for someone who does not let agents into the browser.
        if self.web.is_open(NAME) {
            return self.web.show(find()?.as_deref());
        }
        self.web.show(board)?;
        // What the page does not have, it says once it is open.
        if web_allowed() && !repos.is_empty() {
            let answer = self.web.ask(NAME, Kind::Step, "view", &at(None));
            let linked = board.is_some_and(|id| pick::has(&answer.data, id));
            if let (false, Some(found)) = (linked, pick::board_for(&answer.data, repos)) {
                return open(Some(found));
            }
        }
        Ok(())
    }

    /// Which of the folders, each with its GitHub repositories, `board` is of:
    /// its place in `folders`, and the name of the board. Opens nothing.
    pub fn folder_of(
        &self,
        board: &str,
        web: bool,
        folders: &[Vec<String>],
    ) -> Option<(usize, String)> {
        let view = self.view(None, web, false, &[]).ok()??;
        pick::folder_for(&view, board, folders)
    }
}

/// The arguments that name `board`, or none.
fn at(board: Option<&str>) -> Value {
    board.map_or_else(|| json!({}), |board| json!({ "board": board }))
}

/// Whether the user lets this computer use DuckBord in their browser.
pub fn web_allowed() -> bool {
    WebConfig::load().is_paired()
}

/// Lets agents and the terminal use DuckBord in the browser (the user says
/// yes there; this waits for it), or stops it.
pub fn allow_web(on: bool) -> Result<(), String> {
    if on {
        return duckbord_mcp::web::pair();
    }
    let mut config = WebConfig::load();
    config.turn_off();
    config.save().map_err(|error| error.to_string())
}
