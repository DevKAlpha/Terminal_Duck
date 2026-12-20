//! The app as an agent's MCP server: `terminal-duck --browser-mcp`.
//!
//! This copy opens no window. It passes the agent's messages to the app it
//! runs under, through its pipe (see `bridge.rs`), and the answers back.
//! When there is no such app, or its browser for agents is off, it answers
//! by itself: the tools are listed, and each says why it cannot work.

use std::io::{self, BufRead, Write};

use serde_json::Value;
use term_browser::mcp::{self, Action, Conversation, Reply};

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
        return pass_through(pipe);
    }
    answer_alone()
}

#[cfg(windows)]
fn pass_through(pipe: std::fs::File) -> i32 {
    let Ok(from_app) = pipe.try_clone() else {
        return answer_alone();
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
