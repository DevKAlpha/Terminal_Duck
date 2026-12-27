//! Turning the browser for agents on and off: the pipe agents reach it
//! through, and the entry that tells each installed agent about it.
//!
//! Agents are told only when the user flips the switch, never at start, so
//! their files change only when the user asks.

use serde::Serialize;
use tauri::AppHandle;
use term_lang::{tr, trf};

/// What happened with one agent. Elsewhere than Windows there is none.
#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Serialize)]
pub struct AgentReport {
    agent: String,
    done: bool,
    /// Said to the user.
    note: String,
}

/// Turns the browser for agents on or off. With `tell_agents`, every
/// installed agent (but Codex, which has a browser of its own) gets the
/// browser among its MCP servers, or loses it.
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
    let mut reports: Vec<AgentReport> = claude(on, &exe).into_iter().collect();
    for agent in term_browser::agents::FileAgent::ALL {
        reports.extend(file_agent(agent, on, &home, &exe));
    }
    Ok(reports)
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
#[cfg(windows)]
fn claude(on: bool, exe: &str) -> Option<AgentReport> {
    use term_browser::agents::{claude_add_args, claude_remove_args};
    use term_shell::Probe;

    let program = term_shell::SystemProbe.on_path("claude")?;
    // Taken out first, so an entry from another copy of the app is replaced.
    let removed = run(&program, &claude_remove_args());
    let result = if on {
        run(&program, &claude_add_args(exe))
    } else {
        removed.or(Ok(()))
    };
    Some(AgentReport {
        agent: "Claude Code".to_owned(),
        done: result.is_ok(),
        note: match result {
            Ok(()) if on => tr!(
                "Puede usar el navegador desde su próxima sesión.",
                "It can use the browser from its next session."
            )
            .to_owned(),
            Ok(()) => tr!("Ya no tiene el navegador.", "It no longer has the browser.").to_owned(),
            Err(error) => trf!(
                "No se pudo cambiar: {error}",
                "Could not change it: {error}"
            ),
        },
    })
}

#[cfg(windows)]
fn run(program: &std::path::Path, args: &[String]) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};

    /// No console window flashes while it runs.
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let output = Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|error| error.to_string())?;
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
#[cfg(windows)]
fn file_agent(
    agent: term_browser::agents::FileAgent,
    on: bool,
    home: &std::path::Path,
    exe: &str,
) -> Option<AgentReport> {
    use term_browser::agents::{with_browser, without_browser, ConfigError};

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
        with_browser(agent, &text, exe)
    } else {
        without_browser(agent, &text)
    };
    match changed {
        Ok(Some(new)) => match write_whole(&path, &new) {
            Ok(()) if on => report(
                true,
                tr!(
                    "Puede usar el navegador desde su próxima sesión.",
                    "It can use the browser from its next session."
                )
                .into(),
            ),
            Ok(()) => report(
                true,
                tr!("Ya no tiene el navegador.", "It no longer has the browser.").into(),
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
            tr!("Ya tenía el navegador.", "It already had the browser.").into(),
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
#[cfg(windows)]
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
