//! The last run, brought back: what is open is saved while the app runs,
//! and read when it opens again. Also where the AI agent of a terminal
//! works, for the file manager and the bar under the terminal.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Deserialize;
use tauri::State;
use term_config::{Session, SessionTab};
use term_context::claude::{self, Found};

use crate::state::{AgentRun, AppState, Whereabouts};

/// The last session, if there is one. Read once, when the window opens.
#[tauri::command(async)]
pub fn load_session(state: State<'_, AppState>) -> Option<Session> {
    let session = state.last_session()?;
    Some(if state.config().session.restore_screen {
        session
    } else {
        session.without_screens()
    })
}

/// A tab as the window sends it: what it shows, and the session of its
/// shell when the shell runs.
#[derive(Deserialize)]
pub struct TabIn {
    #[serde(flatten)]
    tab: SessionTab,
    pty: Option<u32>,
}

/// What is open, as the window sends it to be saved.
#[derive(Deserialize)]
pub struct SessionIn {
    tabs: Vec<TabIn>,
    group: Option<String>,
    active: Option<usize>,
    split: Option<[usize; 2]>,
    #[serde(default)]
    last_active: BTreeMap<String, usize>,
}

/// Saves what is open, for the next run.
///
/// The folder of each terminal is the one its shell reported, read here:
/// the window cannot make a terminal start anywhere else next time. A
/// terminal not started in this run keeps the folder it had, when it was
/// one of the last run.
#[tauri::command(async)]
pub fn save_session(state: State<'_, AppState>, session: SessionIn) -> Result<(), String> {
    let tabs = session
        .tabs
        .into_iter()
        .map(|TabIn { mut tab, pty }| {
            tab.folder = match pty {
                Some(id) => match state.places.get(id) {
                    Some(Whereabouts::Local(folder)) => Some(folder.to_string_lossy().into_owned()),
                    _ => None,
                },
                None => tab.folder.filter(|folder| state.is_terminal_folder(folder)),
            };
            tab.kept = tab.kept.filter(|folder| state.is_terminal_folder(folder));
            if let Some(agent) = &mut tab.agent {
                agent.conversation = agent
                    .conversation
                    .take()
                    .filter(|id| claude::is_session_id(id));
            }
            tab
        })
        .collect();
    let saved_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_millis() as u64);
    let saved = Session {
        saved_at,
        tabs,
        group: session.group,
        active: session.active,
        split: session.split,
        last_active: session.last_active,
    }
    .trimmed();
    let saved = if state.config().session.restore_screen {
        saved
    } else {
        saved.without_screens()
    };
    state.save_session(&saved)
}

/// An AI agent as the window sees it.
#[derive(Deserialize)]
pub struct AgentIn {
    program: String,
    /// Its conversation, when the command that started it names one.
    conversation: Option<String>,
}

/// Says which AI agent runs in the terminal of session `id` now, or that
/// none does with `None`. An agent seen for the first time is placed where
/// its shell is, and its time is now.
#[tauri::command]
pub fn set_agent(state: State<'_, AppState>, id: u32, agent: Option<AgentIn>) {
    let Some(AgentIn {
        program,
        conversation,
    }) = agent
    else {
        state.agents().remove(&id);
        return;
    };
    let conversation = conversation.filter(|id| claude::is_session_id(id));
    let folder = match state.places.get(id) {
        Some(Whereabouts::Local(folder)) => Some(folder),
        _ => None,
    };
    let mut agents = state.agents();
    match agents.get_mut(&id) {
        Some(run) if run.program == program => {
            if conversation.is_some() {
                run.conversation = conversation;
            }
        }
        _ => {
            agents.insert(
                id,
                AgentRun {
                    program,
                    conversation,
                    folder,
                    since: SystemTime::now() - Duration::from_secs(2),
                },
            );
        }
    }
}

/// The conversation of the Claude Code running in the terminal of session
/// `id`. When the command did not name it, it is the one transcript of its
/// folder written since it started; with another Claude Code of unknown
/// conversation in the same folder, which is whose cannot be told, and
/// there is no answer.
#[tauri::command(async)]
pub fn agent_conversation(state: State<'_, AppState>, id: u32) -> Option<String> {
    let (folder, since, taken) = {
        let agents = state.agents();
        let run = agents.get(&id)?;
        if run.conversation.is_some() || run.program != "claude" {
            return run.conversation.clone();
        }
        let folder = run.folder.clone()?;
        let shared = agents.iter().any(|(other, them)| {
            *other != id
                && them.program == "claude"
                && them.conversation.is_none()
                && them.folder.as_ref() == Some(&folder)
        });
        if shared {
            return None;
        }
        let taken: Vec<String> = agents
            .values()
            .filter_map(|them| them.conversation.clone())
            .collect();
        (folder, run.since, taken)
    };
    let Found::One(conversation) =
        claude::conversation_since(&claude_dir()?, &folder, since, &taken)
    else {
        return None;
    };
    if let Some(run) = state.agents().get_mut(&id) {
        run.conversation = Some(conversation.clone());
    }
    Some(conversation)
}

/// Where the terminal of session `id` works: the folder its Claude Code is
/// in, when one runs there with a known conversation, else where its shell
/// is. Other agents stay where they started, which is where the shell is.
pub fn working_place(state: &AppState, id: u32) -> Option<Whereabouts> {
    let place = state.places.get(id);
    let conversation = state
        .agents()
        .get(&id)
        .filter(|run| run.program == "claude")
        .and_then(|run| run.conversation.clone());
    if let (Some(Whereabouts::Local(_)), Some(conversation)) = (&place, conversation) {
        if let Some(folder) = agent_folder(&conversation) {
            return Some(Whereabouts::Local(folder));
        }
    }
    place
}

/// The folder the conversation `id` of Claude Code is working in now, when
/// it is a folder of this machine that exists. The transcript is the
/// agent's output: it gets the same distrust as what a shell reports.
fn agent_folder(id: &str) -> Option<PathBuf> {
    let transcript = claude::transcript(&claude_dir()?, id)?;
    claude::last_folder(&transcript).filter(|folder| {
        folder.is_absolute()
            && !term_context::is_on_another_machine(&folder.to_string_lossy())
            && folder.is_dir()
    })
}

/// The folder of Claude Code's own files.
fn claude_dir() -> Option<PathBuf> {
    claude::claude_dir(
        std::env::var("CLAUDE_CONFIG_DIR").ok().as_deref(),
        dirs::home_dir().as_deref(),
    )
}
