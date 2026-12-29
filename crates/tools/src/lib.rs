//! Developer tools people expect to find in a terminal (Git, Node.js,
//! Python, Docker, the compilers of common languages, a few utilities).
//!
//! This crate only *reports*: which tools are missing, the command that
//! installs each one with the package manager of this system, and which ones
//! the project in a folder calls for. It never runs an installer. The app
//! shows the command and runs it in a visible tab after the user asks for it,
//! because installing software changes the machine, can need administrator
//! rights and comes with licence terms.

use std::ffi::OsString;
use std::path::Path;

use serde::Serialize;

mod agents;
mod catalogue;
#[cfg(windows)]
mod links;
mod path;
mod project;
mod ssh;

pub use agents::{detect_agents, detect_agents_with, AgentStatus};
pub use catalogue::Group;
#[cfg(windows)]
pub use links::set_link_program;
#[cfg(windows)]
pub use path::set_on_user_path;
pub use path::{fresh_path, programs_on};
pub use project::{project_needs, Need};
pub use ssh::{parse_hosts, ssh_status, SshHost, SshStatus};

use catalogue::{AgentNeed, PACKAGE_MANAGERS, TOOLS, WSL_DISTRO};

/// A tool and whether this machine has it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ToolStatus {
    pub id: &'static str,
    /// Name shown to the user.
    pub name: &'static str,
    /// The commands the user gains, shown next to the name.
    pub provides: &'static str,
    /// What it is for, in a few words.
    pub about: &'static str,
    pub group: Group,
    /// What the user types to use it, in lower case.
    pub commands: &'static [&'static str],
    pub installed: bool,
    /// Command that installs the tool here. `None` when this system has no
    /// package manager we know; the user then follows `website`.
    pub install_command: Option<&'static str>,
    /// Official download page.
    pub website: &'static str,
    /// Why the AI agents the terminal opens need it here, when they do.
    pub for_agents: Option<&'static str>,
}

/// Status of every known tool on this machine.
///
/// Uses [`fresh_path`], so a tool installed while the app is open is found
/// without a restart.
pub fn detect() -> Vec<ToolStatus> {
    detect_with(&system_lookup(), cfg!(windows))
}

/// A lookup against the PATH a new tab would get.
fn system_lookup() -> impl Fn(&str) -> bool {
    let path = fresh_path().or_else(|| std::env::var_os("PATH"));
    move |program| {
        if program == WSL_DISTRO {
            return wsl_has_distro();
        }
        on_path(program, path.as_ref())
    }
}

/// The Spanish or the English of a pair, by the language in use.
fn said(pair: [&'static str; 2]) -> &'static str {
    term_lang::tr!(pair[0], pair[1])
}

/// Same as [`detect`], with the PATH lookup and the system supplied by the
/// caller. `is_on_path` also answers [`WSL_DISTRO`].
pub fn detect_with(is_on_path: &dyn Fn(&str) -> bool, windows: bool) -> Vec<ToolStatus> {
    let manager = PACKAGE_MANAGERS
        .iter()
        .find(|manager| is_on_path(manager))
        .copied();

    TOOLS
        .iter()
        .filter(|tool| windows || !tool.windows_only)
        .map(|tool| ToolStatus {
            id: tool.id,
            name: tool.name,
            provides: tool.provides,
            about: said(tool.about),
            group: tool.group,
            commands: tool.commands,
            installed: tool.programs.iter().any(|program| is_on_path(program)),
            install_command: tool
                .installers
                .iter()
                .find(|(name, _)| Some(*name) == manager)
                .map(|(_, command)| *command),
            website: tool.website,
            for_agents: match tool.agents {
                AgentNeed::No => None,
                AgentNeed::Everywhere(why) => Some(said(why)),
                AgentNeed::OnWindows(why) => windows.then_some(said(why)),
            },
        })
        .collect()
}

fn on_path(program: &str, path: Option<&OsString>) -> bool {
    let cwd = std::env::current_dir().unwrap_or_default();
    let Ok(mut found) = which::which_in_all(program, path, cwd) else {
        return false;
    };
    // Windows ships `python.exe` as a shortcut that opens the Store.
    let python = matches!(program, "python" | "python3");
    found.any(|path| !(python && is_store_shortcut(&path)))
}

/// Whether `found` is the shortcut to the Microsoft Store that Windows puts
/// in `WindowsApps` for Python: it installs nothing until it is run. A
/// Python installed from the Store lives there too, next to its package
/// folder, and that one counts.
fn is_store_shortcut(found: &Path) -> bool {
    let Some(folder) = found.parent() else {
        return false;
    };
    if !folder.ends_with(Path::new("Microsoft").join("WindowsApps")) {
        return false;
    }
    let from_store = std::fs::read_dir(folder).is_ok_and(|entries| {
        entries.flatten().any(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .starts_with("PythonSoftwareFoundation.Python.")
        })
    });
    !from_store
}

/// Whether WSL has a Linux distribution to open. `wsl.exe` alone says
/// nothing: Windows has it before anything is installed.
#[cfg(windows)]
fn wsl_has_distro() -> bool {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Lxss")
        .is_ok_and(|key| key.enum_keys().flatten().next().is_some())
}

#[cfg(not(windows))]
fn wsl_has_distro() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    fn status<'a>(tools: &'a [ToolStatus], id: &str) -> &'a ToolStatus {
        tools.iter().find(|tool| tool.id == id).expect("known tool")
    }

    #[test]
    fn reports_installed_and_missing_tools() {
        let tools = detect_with(&|program| program == "node", false);

        assert!(status(&tools, "node").installed);
        assert!(!status(&tools, "docker").installed);
    }

    #[test]
    fn any_of_its_programs_means_a_tool_is_there() {
        let tools = detect_with(&|program| program == "py", true);

        assert!(status(&tools, "python").installed);
    }

    #[test]
    fn offers_the_command_of_the_package_manager_on_this_system() {
        let tools = detect_with(&|program| program == "winget", true);

        assert_eq!(
            status(&tools, "node").install_command,
            Some("winget install --exact --id OpenJS.NodeJS.LTS")
        );
        assert_eq!(
            status(&tools, "docker").install_command,
            Some("winget install --exact --id Docker.DockerDesktop")
        );
        assert_eq!(status(&tools, "wsl").install_command, Some("wsl --install"));
    }

    #[test]
    fn prefers_the_system_package_manager_over_homebrew() {
        let tools = detect_with(&|program| program == "brew" || program == "apt-get", false);

        assert_eq!(
            status(&tools, "node").install_command,
            Some("sudo apt-get install -y nodejs npm")
        );
    }

    #[test]
    fn has_no_command_without_a_known_package_manager() {
        let tools = detect_with(&|_| false, false);

        assert!(tools.iter().all(|tool| tool.install_command.is_none()));
        assert!(tools
            .iter()
            .all(|tool| tool.website.starts_with("https://")));
    }

    #[test]
    fn has_no_command_when_the_manager_does_not_carry_the_tool() {
        let tools = detect_with(&|program| program == "dnf", false);

        assert!(status(&tools, "node").install_command.is_some());
        assert!(status(&tools, "docker").install_command.is_none());
    }

    #[test]
    fn windows_tools_are_offered_on_windows_only() {
        let linux = detect_with(&|_| false, false);
        let windows = detect_with(&|_| false, true);

        assert!(linux
            .iter()
            .all(|tool| tool.id != "wsl" && tool.id != "pwsh"));
        assert!(!status(&windows, "wsl").installed);
        assert!(status(&detect_with(&|program| program == WSL_DISTRO, true), "wsl").installed);
    }

    #[test]
    fn says_why_the_agents_need_a_tool() {
        let windows = detect_with(&|_| false, true);
        let linux = detect_with(&|_| false, false);

        assert!(status(&windows, "node").for_agents.is_some());
        assert!(status(&linux, "node").for_agents.is_some());
        assert!(status(&windows, "git").for_agents.is_some());
        assert!(status(&linux, "git").for_agents.is_none());
        assert!(status(&linux, "docker").for_agents.is_none());
    }

    #[test]
    fn the_catalogue_is_well_formed() {
        let mut ids: Vec<&str> = TOOLS.iter().map(|tool| tool.id).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), TOOLS.len(), "ids repeat");

        let mut commands: Vec<&str> = TOOLS
            .iter()
            .flat_map(|tool| tool.commands)
            .copied()
            .collect();
        let all = commands.len();
        commands.sort_unstable();
        commands.dedup();
        assert_eq!(commands.len(), all, "two tools claim one command");

        for tool in TOOLS {
            assert!(!tool.programs.is_empty(), "{} has no program", tool.id);
            assert!(
                tool.commands
                    .iter()
                    .all(|command| *command == command.to_lowercase()),
                "{} has a command in upper case",
                tool.id
            );
            for (manager, _) in tool.installers {
                assert!(PACKAGE_MANAGERS.contains(manager), "{}: {manager}", tool.id);
            }
        }
    }

    #[test]
    fn the_store_shortcut_for_python_is_not_python() {
        let base = tempfile::tempdir().unwrap();
        let apps = base.path().join("Microsoft").join("WindowsApps");
        std::fs::create_dir_all(&apps).unwrap();
        let shortcut = apps.join("python.exe");
        std::fs::write(&shortcut, "").unwrap();

        assert!(is_store_shortcut(&shortcut));
        std::fs::create_dir(apps.join("PythonSoftwareFoundation.Python.3.13_qbz5n2kfra8p0"))
            .unwrap();
        assert!(!is_store_shortcut(&shortcut));
        assert!(!is_store_shortcut(
            &base.path().join("Python313").join("python.exe")
        ));
    }

    #[test]
    fn detection_runs_on_this_machine() {
        let expected = TOOLS
            .iter()
            .filter(|tool| cfg!(windows) || !tool.windows_only)
            .count();
        assert_eq!(detect().len(), expected);
    }
}
