//! Giving the installed agents the servers of this app: the browser and the
//! other terminals, with the pipe they reach them through, and the boards of
//! DuckBord.
//!
//! Agents are told only when the user asks (the switch, or a new set), never
//! at start, so their files change only then.
#![cfg_attr(not(windows), allow(dead_code, unused_imports))]

use serde::Serialize;
use tauri::AppHandle;
use term_browser::agents::{
    claude_add_args, claude_remove_args, codex_add_args, codex_remove_args, with_server,
    without_server, ConfigError, FileAgent, Server,
};
use term_lang::{tr, trf};
use term_shell::Probe;

/// The name BrowserSkynnet has among an agent's MCP servers.
#[cfg(windows)]
const SKYNNET: &str = "browser-skynnet";

/// What happened with one agent.
#[derive(Debug, Serialize)]
pub struct AgentReport {
    pub agent: String,
    pub done: bool,
    /// Said to the user.
    pub note: String,
}

/// Gives the boards of DuckBord to every installed agent, or takes them back.
/// `exe` is the `duckbord` program.
pub fn duckbord(on: bool, exe: &str) -> Result<Vec<AgentReport>, String> {
    let server = Server {
        name: "duckbord",
        exe,
        arg: "mcp",
    };
    let what = tr!("tus tableros de DuckBord", "your DuckBord boards");
    let home = dirs::home_dir().ok_or_else(|| "no home folder".to_owned())?;
    let mut reports: Vec<AgentReport> = [claude(on, server, what), codex(on, server, what)]
        .into_iter()
        .flatten()
        .collect();
    for agent in FileAgent::ALL {
        reports.extend(file_agent(agent, on, &home, server, what));
    }
    Ok(reports)
}

/// Turns the browser and the other terminals for agents on or off. With
/// `tell_agents`, every installed agent gets the terminals among its MCP
/// servers, and the browser too (but Codex, which has a browser of its
/// own); or loses them. BrowserSkynnet, when it is installed, goes with
/// them to every agent.
#[cfg(windows)]
#[tauri::command(async)]
pub fn agent_browser_set(
    app: AppHandle,
    on: bool,
    tell_agents: bool,
) -> Result<Vec<AgentReport>, String> {
    if on {
        crate::bridge::start(&app)?;
    } else {
        crate::bridge::stop(&app);
    }
    if !tell_agents {
        return Ok(Vec::new());
    }
    let exe = std::env::current_exe().map_err(|error| error.to_string())?;
    let exe = exe.to_string_lossy();
    let home = dirs::home_dir().ok_or_else(|| "no home folder".to_owned())?;
    let browser = Server::browser(&exe);
    let team = Server {
        name: term_team::SERVER_NAME,
        exe: &exe,
        arg: term_team::RELAY_ARG,
    };
    let both = tr!(
        "el navegador y las demás terminales",
        "the browser and the other terminals"
    );
    let terminals = tr!("las demás terminales", "the other terminals");
    let skynnet = crate::skynnet::installed();
    let skynnet = skynnet.as_ref().map(|exe| exe.to_string_lossy());
    let background = skynnet.as_ref().map(|exe| Server {
        name: SKYNNET,
        exe,
        arg: "mcp",
    });
    // One line per agent: the first server that failed, or else the last one,
    // which says what they all are.
    let mut reports = Vec::new();
    let servers = || {
        [Some(browser), background, Some(team)]
            .into_iter()
            .flatten()
    };
    reports.extend(one_line(servers().map(|server| claude(on, server, both))));
    reports.extend(one_line(
        servers()
            .filter(|server| server.name != browser.name)
            .map(|server| codex(on, server, terminals)),
    ));
    for agent in FileAgent::ALL {
        reports.extend(one_line(
            servers().map(|server| file_agent(agent, on, &home, server, both)),
        ));
    }
    Ok(reports)
}

/// What to tell the user about an agent, from what each server said.
#[cfg_attr(not(windows), allow(dead_code))]
fn one_line(said: impl Iterator<Item = Option<AgentReport>>) -> Option<AgentReport> {
    let mut last = None;
    for report in said.flatten() {
        if !report.done {
            return Some(report);
        }
        last = Some(report);
    }
    last
}

#[cfg(not(windows))]
#[tauri::command]
pub fn agent_browser_set(
    _app: AppHandle,
    _on: bool,
    _tell_agents: bool,
) -> Result<Vec<AgentReport>, String> {
    Err(tr!(
        "El navegador para agentes funciona solo en Windows por ahora.",
        "The browser for agents works only on Windows for now."
    )
    .to_owned())
}

/// Claude Code is told with its own command, which knows where it keeps
/// its servers.
fn claude(on: bool, server: Server, what: &str) -> Option<AgentReport> {
    let (add, remove) = (claude_add_args(server), claude_remove_args(server.name));
    by_command("claude", "Claude Code", on, &add, &remove, what)
}

/// Codex too.
fn codex(on: bool, server: Server, what: &str) -> Option<AgentReport> {
    let (add, remove) = (codex_add_args(server), codex_remove_args(server.name));
    by_command("codex", "Codex", on, &add, &remove, what)
}

/// An agent that has a command to add and remove servers.
fn by_command(
    program: &str,
    name: &str,
    on: bool,
    add: &[String],
    remove: &[String],
    what: &str,
) -> Option<AgentReport> {
    let program = term_shell::SystemProbe.on_path(program)?;
    // Taken out first, so an entry from another copy of the app is replaced.
    let removed = run(&program, remove);
    let result = if on {
        run(&program, add)
    } else {
        removed.or(Ok(()))
    };
    Some(AgentReport {
        agent: name.to_owned(),
        done: result.is_ok(),
        note: match result {
            Ok(()) if on => trf!(
                "Puede usar {what} desde su próxima sesión.",
                "It can use {what} from its next session."
            ),
            Ok(()) => trf!("Ya no puede usar {what}.", "It can no longer use {what}."),
            Err(error) => trf!(
                "No se pudo cambiar: {error}",
                "Could not change it: {error}"
            ),
        },
    })
}

fn run(program: &std::path::Path, args: &[String]) -> Result<(), String> {
    use std::process::{Command, Stdio};

    let mut command = Command::new(program);
    command.args(args).stdin(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        /// No console window flashes while it runs.
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let output = command.output().map_err(|error| error.to_string())?;
    if output.status.success() {
        return Ok(());
    }
    let said = String::from_utf8_lossy(&output.stderr);
    let said = said
        .lines()
        .find(|line| !line.trim().is_empty())
        .unwrap_or(tr!("falló", "failed"));
    Err(said.trim().chars().take(200).collect())
}

/// Gemini CLI, OpenCode and GitHub Copilot CLI read a JSON file. An agent
/// whose folder is not there is not installed, and is left alone.
fn file_agent(
    agent: FileAgent,
    on: bool,
    home: &std::path::Path,
    server: Server,
    what: &str,
) -> Option<AgentReport> {
    if !agent.folder(home).is_dir() {
        return None;
    }
    let path = agent.config_file(home);
    let report = |done: bool, note: String| {
        Some(AgentReport {
            agent: agent.name().to_owned(),
            done,
            note,
        })
    };
    let text = match std::fs::read_to_string(&path) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(error) => {
            return report(
                false,
                trf!(
                    "No se pudo leer su configuración: {error}",
                    "Could not read its settings: {error}"
                ),
            )
        }
    };
    let changed = if on {
        with_server(agent, &text, server)
    } else {
        without_server(agent, &text, server.name)
    };
    match changed {
        Ok(Some(new)) => match write_whole(&path, &new) {
            Ok(()) if on => report(
                true,
                trf!(
                    "Puede usar {what} desde su próxima sesión.",
                    "It can use {what} from its next session."
                ),
            ),
            Ok(()) => report(
                true,
                trf!("Ya no puede usar {what}.", "It can no longer use {what}."),
            ),
            Err(error) => report(
                false,
                trf!(
                    "No se pudo guardar su configuración: {error}",
                    "Could not save its settings: {error}"
                ),
            ),
        },
        Ok(None) if on => report(
            true,
            trf!("Ya podía usar {what}.", "It could already use {what}."),
        ),
        Ok(None) => None,
        Err(ConfigError::NotJson) => report(
            false,
            trf!(
                "Su configuración tiene comentarios o un error, y no se tocó: {}",
                "Its settings have comments or an error, and were not touched: {}",
                path.display()
            ),
        ),
        Err(ConfigError::Unexpected) => report(
            false,
            trf!(
                "Su configuración tiene otra forma, y no se tocó: {}",
                "Its settings have another shape, and were not touched: {}",
                path.display()
            ),
        ),
    }
}

/// Writes the whole file or nothing: a half-written configuration would
/// break the agent.
fn write_whole(path: &std::path::Path, text: &str) -> std::io::Result<()> {
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let mut temporary = path.as_os_str().to_owned();
    temporary.push(".terminal-duck.tmp");
    std::fs::write(&temporary, text)?;
    std::fs::rename(&temporary, path).inspect_err(|_| {
        let _ = std::fs::remove_file(&temporary);
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(note: &str, done: bool) -> Option<AgentReport> {
        Some(AgentReport {
            agent: "Codex".to_owned(),
            done,
            note: note.to_owned(),
        })
    }

    #[test]
    fn an_agent_has_one_line_and_a_failure_is_not_hidden() {
        let line = |said: Vec<Option<AgentReport>>| one_line(said.into_iter());
        assert!(line(vec![None, None]).is_none());
        assert_eq!(
            line(vec![said("a", true), said("b", true), None])
                .unwrap()
                .note,
            "b"
        );
        assert_eq!(
            line(vec![said("a", true), said("bad", false), said("c", true)])
                .unwrap()
                .note,
            "bad"
        );
    }
}
