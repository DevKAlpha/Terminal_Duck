//! Terminals that work together, on the side of the app.
//!
//! What an agent asks through its link (see `bridge.rs`) is about the
//! terminals, which the window keeps: their names, sets and agents, what
//! they show, the messages waiting for each one. So each request goes to the
//! window as a `team-ask` event, and the window answers with `team_answer`.
//! Nobody waits more than `WAIT` for it.
#![cfg_attr(not(windows), allow(dead_code))]

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State};
use term_team::{Action, Limiter, Reply, Terminal};

/// How long the window has to answer.
const WAIT: Duration = Duration::from_secs(3);

/// The requests that wait for the window, and the messages each terminal
/// sent. Managed by Tauri.
#[derive(Default)]
pub struct Team {
    next: AtomicU64,
    waiting: Mutex<HashMap<u64, Sender<Result<Value, String>>>>,
    limiter: Mutex<Limiter>,
}

/// A request for the window.
#[derive(Clone, Serialize)]
struct Ask<'a> {
    ask: u64,
    /// `list`, `send`, `read` or `open`.
    kind: &'a str,
    /// The session of the terminal whose agent asks.
    from: u32,
    args: Value,
}

impl Team {
    /// What the window answers to `kind` with `args`, for the agent of the
    /// terminal whose session is `from`.
    fn ask(&self, app: &AppHandle, kind: &str, from: u32, args: Value) -> Result<Value, String> {
        let ask = self.next.fetch_add(1, Ordering::Relaxed) + 1;
        let (sender, answer) = mpsc::channel();
        self.waiting
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(ask, sender);
        let result = match app.emit(
            "team-ask",
            Ask {
                ask,
                kind,
                from,
                args,
            },
        ) {
            Ok(()) => answer.recv_timeout(WAIT).unwrap_or_else(|_| {
                Err("The window of Terminal_Duck did not answer in time. Try again.".to_owned())
            }),
            Err(error) => Err(error.to_string()),
        };
        self.waiting
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .remove(&ask);
        result
    }

    /// Whether the terminal `from` may send one more message or open one
    /// more terminal now.
    fn allow(&self, from: u32) -> bool {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |since| since.as_millis() as u64);
        self.limiter
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .allow(from, now)
    }
}

/// The window's answer to the request `ask`: `value` when `ok`, else the
/// reason it could not be done, for the agent.
#[tauri::command]
pub fn team_answer(team: State<'_, Team>, ask: u64, ok: bool, value: Value) {
    let waiting = team
        .waiting
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .remove(&ask);
    if let Some(sender) = waiting {
        let _ = sender.send(if ok {
            Ok(value)
        } else {
            Err(value
                .as_str()
                .unwrap_or("It could not be done.")
                .chars()
                .take(500)
                .collect())
        });
    }
}

/// What one agent does with the other terminals.
pub struct Hands {
    app: AppHandle,
    /// The session of the agent's terminal.
    session: u32,
}

impl Hands {
    pub fn new(app: AppHandle, session: u32) -> Self {
        Self { app, session }
    }

    fn run(&self, action: Action) -> Result<String, String> {
        let team = self.app.state::<Team>();
        let ask = |kind: &str, args: Value| team.ask(&self.app, kind, self.session, args);
        let too_many = || {
            format!(
                "Your terminal sent {} messages in the last minute. Wait a moment.",
                term_team::PER_MINUTE
            )
        };
        match action {
            Action::List => {
                let terminals: Vec<Terminal> =
                    serde_json::from_value(ask("list", json!({}))?).map_err(|e| e.to_string())?;
                Ok(term_team::list_text(&terminals))
            }
            Action::Send { to, text } => {
                if !team.allow(self.session) {
                    return Err(too_many());
                }
                let said = ask("send", json!({ "to": to, "text": text }))?;
                Ok(said.as_str().unwrap_or("Sent.").to_owned())
            }
            Action::Read { id, lines } => {
                let shown: Vec<String> =
                    serde_json::from_value(ask("read", json!({ "id": id, "lines": lines }))?)
                        .map_err(|e| e.to_string())?;
                Ok(term_team::screen_text(id, &shown))
            }
            Action::Open { agent, task, name } => {
                if !team.allow(self.session) {
                    return Err(too_many());
                }
                let opened = ask(
                    "open",
                    json!({ "agent": agent, "task": task, "name": name }),
                )?;
                Ok(format!(
                    "Opened terminal {opened}. Its agent gets the task as soon as it is ready, as a message from you, and can answer you with terminal_send."
                ))
            }
        }
    }
}

impl term_team::Team for Hands {
    fn act(&mut self, action: Action) -> Reply {
        match self.run(action) {
            Ok(text) => Reply::Text(text),
            Err(problem) => Reply::Failed(problem),
        }
    }
}
