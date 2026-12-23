//! DuckBord, the Kanban app of the same author, inside the terminal.
//!
//! `duckbord-mcp` does the talking: it is the same library behind the
//! `duckbord` program that agents and people use from any terminal. Here is
//! what the window needs: the boards, one of them as it is now, and the
//! links of DuckBord that open a card in the terminal ([`card_link`]).

pub mod card_link;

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
    /// when DuckBord is closed, unless it may be started (`start`).
    pub fn view(
        &self,
        board: Option<&str>,
        web: bool,
        start: bool,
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
        let args = board.map_or_else(|| json!({}), |board| json!({ "board": board }));
        let answer = self.call(web, Kind::Step, "view", &args);
        if answer.ok {
            Ok(Some(answer.data))
        } else {
            Err(answer.text)
        }
    }

    /// Brings DuckBord to the front, at `board`.
    pub fn show(&self, board: Option<&str>, web: bool) -> Result<(), String> {
        let args = board.map_or_else(|| json!({}), |board| json!({ "board": board }));
        let answer = self.call(web, Kind::Tool, "app_open", &args);
        answer.ok.then_some(()).ok_or(answer.text)
    }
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
