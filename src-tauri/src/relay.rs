//! The app as an agent's MCP server: `terminal-duck --browser-mcp`, and
//! `terminal-duck --team-mcp` for the other terminals.
//!
//! This copy opens no window. It passes the agent's messages to the app it
//! runs under, through its pipe (see `bridge.rs`), and the answers back.
//! When there is no such app, or its browser for agents is off, it answers
//! by itself: the tools are listed, and each says why it cannot work.

use std::io::{self, BufRead, Write};

use serde_json::Value;
use term_browser::mcp::{self, Action, Conversation, Reply};

/// Why the other terminals cannot be reached from where the agent runs.
const NO_TEAM: &str = "The other terminals of Terminal_Duck cannot be reached from here. Start this agent in a terminal of Terminal_Duck, with «Agents» turned on in its side panel; if it runs in one, that Terminal_Duck is older than this tool and needs an update.";

/// Why the browser cannot be reached from where the agent runs.
const NOT_HERE: &str = "The browser of Terminal_Duck cannot be reached from here. Start this agent in a terminal of Terminal_Duck, with the browser for agents turned on in its side panel.";

/// A browser that only says why it cannot work.
pub struct Refuse(pub &'static str);

impl mcp::Browser for Refuse {
    fn act(&mut self, _: Action, _: &str) -> Reply {
        Reply::Failed(self.0.to_owned())
    }
}

/// Runs until the agent closes its side. Returns the exit code.
pub fn run() -> i32 {
    #[cfg(windows)]
    if let Some(pipe) = crate::bridge::connect() {
        return pass_through(pipe, answer_alone);
    }
    answer_alone()
}

/// The link about the other terminals. Runs until the agent closes its
/// side. Returns the exit code.
pub fn run_team() -> i32 {
    #[cfg(windows)]
    if let Some(mut pipe) = crate::bridge::connect() {
        // The app learns what this link is about, and says the same back.
        // An older app, which only knows the browser, answers with an error:
        // the terminals cannot be reached through it.
        let hello = Value::String(term_team::HELLO.to_owned()).to_string();
        let heard = say(&mut pipe, term_team::HELLO).is_ok()
            && pipe
                .try_clone()
                .ok()
                .and_then(|from_app| crate::bridge::read_line(&mut io::BufReader::new(from_app)))
                .is_some_and(|answer| answer.trim() == hello);
        if heard {
            return pass_through(pipe, team_alone);
        }
    }
    team_alone()
}

/// The terminals, answered by this copy: each tool says why it cannot work.
fn team_alone() -> i32 {
    struct Away;
    impl term_team::Team for Away {
        fn act(&mut self, _: term_team::Action) -> term_team::Reply {
            term_team::Reply::Failed(NO_TEAM.to_owned())
        }
    }
    let mut talk = term_team::Conversation::default();
    let stdin = io::stdin();
    let mut to_agent = io::stdout().lock();
    for line in stdin.lock().lines() {
        let Ok(line) = line else {
            return 1;
        };
        if line.trim().is_empty() {
            continue;
        }
        let answer = match serde_json::from_str::<Value>(&line) {
            Ok(message) => talk.answer(&message, &mut Away),
            Err(_) => Some(term_team::parse_error()),
        };
        if let Some(answer) = answer {
            if say(&mut to_agent, &answer.to_string()).is_err() {
                return 1;
            }
        }
    }
    0
}

#[cfg(windows)]
fn pass_through(pipe: std::fs::File, alone: fn() -> i32) -> i32 {
    let Ok(from_app) = pipe.try_clone() else {
        return alone();
    };
    let mut from_app = io::BufReader::new(from_app);
    let mut to_app = pipe;
    let mut from_agent = io::stdin().lock();
    let mut to_agent = io::stdout().lock();
    while let Some(line) = crate::bridge::read_line(&mut from_agent) {
        let mut out = line;
        out.push('\n');
        if to_app
            .write_all(out.as_bytes())
            .and_then(|()| to_app.flush())
            .is_err()
        {
            return 1;
        }
        // Exactly one line comes back for each line sent; empty when the
        // message needed no answer.
        let Some(answer) = crate::bridge::read_line(&mut from_app) else {
            return 1;
        };
        if !answer.trim().is_empty() && say(&mut to_agent, &answer).is_err() {
            return 1;
        }
    }
    0
}

fn answer_alone() -> i32 {
    let mut talk = Conversation::default();
    let mut refuse = Refuse(NOT_HERE);
    let stdin = io::stdin();
    let mut to_agent = io::stdout().lock();
    for line in stdin.lock().lines() {
        let Ok(line) = line else {
            return 1;
        };
        if line.trim().is_empty() {
            continue;
        }
        let answer = match serde_json::from_str::<Value>(&line) {
            Ok(message) => talk.answer(&message, &mut refuse),
            Err(_) => Some(mcp::parse_error()),
        };
        if let Some(answer) = answer {
            if say(&mut to_agent, &answer.to_string()).is_err() {
                return 1;
            }
        }
    }
    0
}

fn say(out: &mut impl Write, line: &str) -> io::Result<()> {
    out.write_all(line.as_bytes())?;
    out.write_all(b"\n")?;
    out.flush()
}
