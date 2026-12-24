//! What the user added from third parties, read from the files where each
//! program keeps it: the MCP servers of the AI agents, their plugins,
//! skills and hooks, what was added to Terminal_Duck, and the libraries of a
//! project.
//!
//! Nothing here runs a program or reaches the network. It reads text, says
//! what it found and what deserves a look ([`risk`]), and prepares what the
//! app needs to try an MCP server ([`probe`]) or to ask a public database of
//! vulnerabilities ([`osv`]) when the user asks for it.
//!
//! What goes to the window never holds a secret: values of environment
//! variables and headers stay here, and arguments that look like keys are
//! masked ([`risk::masked`]).

pub mod deps;
pub mod jsonc;
pub mod mcp;
pub mod osv;
pub mod plugins;
pub mod probe;
pub mod risk;
pub mod scan;
pub mod skills;

use serde::Serialize;

/// How much a finding matters.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    /// Worth knowing, nothing wrong.
    Info,
    /// Worth a look: it may be fine, or it may be a risk.
    Warning,
    /// A risk to deal with: a key written in a file, a script downloaded
    /// and run.
    Danger,
}

/// Something that deserves a look. The window says it in words; `code`
/// says which finding it is, and `detail` what it is about (a key's name,
/// a package), never a secret.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Warning {
    pub level: Level,
    pub code: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

impl Warning {
    pub fn new(level: Level, code: &'static str) -> Self {
        Self {
            level,
            code,
            detail: None,
        }
    }

    pub fn about(level: Level, code: &'static str, detail: impl Into<String>) -> Self {
        Self {
            level,
            code,
            detail: Some(detail.into()),
        }
    }
}

/// One thing the user added: an MCP server, a plugin, a skill, a command, a
/// hook, an extension, an entry of the app's menu.
#[derive(Debug, Clone, Serialize)]
pub struct Item {
    /// Names it in later requests of the window (to try it, to show its
    /// file). Means nothing outside the scan that made it.
    pub id: String,
    /// `mcp`, `plugin`, `marketplace`, `skill`, `command`, `hook`,
    /// `extension`, `agent` (an entry of the menu), `program`, `background`
    /// or `rules`.
    pub kind: &'static str,
    pub name: String,
    /// The AI agent it belongs to: `claude`, `codex`, `gemini`,
    /// `opencode` or `copilot`. `None` for what belongs to the app.
    pub agent: Option<&'static str>,
    /// Who it applies to: `user` (every project), `project` (declared by
    /// the project, so it comes with its repository), `local` (this
    /// project, for this user only), `plugin`, `extension` or `app`.
    pub scope: &'static str,
    /// The plugin or extension it comes with.
    pub via: Option<String>,
    /// What it runs or reaches (a command, an address), or what it is for.
    /// Keys are masked.
    pub detail: Option<String>,
    /// Where it came from: `github:owner/repo`, `npm:package`, a folder…
    pub source: Option<String>,
    pub version: Option<String>,
    /// `None` when its program does not say.
    pub enabled: Option<bool>,
    /// The file that declares it, written short (`~` for the home folder).
    pub file: Option<String>,
    pub warnings: Vec<Warning>,
    /// Whether it can be tried: an MCP server.
    pub can_probe: bool,
    /// What the user types in its agent to call it (`/review`, `$pdf`),
    /// for a skill or a command the user can call.
    pub invoke: Option<String>,
}

impl Item {
    pub fn new(kind: &'static str, name: impl Into<String>, scope: &'static str) -> Self {
        Self {
            id: String::new(),
            kind,
            name: name.into(),
            agent: None,
            scope,
            via: None,
            detail: None,
            source: None,
            version: None,
            enabled: None,
            file: None,
            warnings: Vec::new(),
            can_probe: false,
            invoke: None,
        }
    }
}

/// The ecosystems the database of vulnerabilities knows, by its names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
pub enum Ecosystem {
    #[serde(rename = "npm")]
    Npm,
    #[serde(rename = "crates.io")]
    Crates,
    #[serde(rename = "PyPI")]
    PyPi,
    #[serde(rename = "Packagist")]
    Packagist,
    #[serde(rename = "Go")]
    Go,
}

impl Ecosystem {
    /// The name the database of vulnerabilities uses.
    pub fn osv_name(self) -> &'static str {
        match self {
            Ecosystem::Npm => "npm",
            Ecosystem::Crates => "crates.io",
            Ecosystem::PyPi => "PyPI",
            Ecosystem::Packagist => "Packagist",
            Ecosystem::Go => "Go",
        }
    }
}

/// A package at an exact version: what a database of vulnerabilities can
/// be asked about.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Package {
    pub ecosystem: Ecosystem,
    pub name: String,
    pub version: String,
}

/// A library a project uses, declared in one of its manifests.
#[derive(Debug, Clone, Serialize)]
pub struct Dependency {
    pub name: String,
    /// What the manifest asks for (`^1.2.0`, a Git address…).
    pub declared: Option<String>,
    /// The version in use, from the lock file.
    pub version: Option<String>,
    /// Only to develop the project (tests, building).
    pub dev: bool,
    pub warnings: Vec<Warning>,
}

/// The libraries declared in one manifest of a project (`package.json`,
/// `Cargo.toml`…).
#[derive(Debug, Clone, Serialize)]
pub struct Library {
    pub id: String,
    /// The manifest, from the folder of the project (`ui/package.json`).
    pub file: String,
    pub ecosystem: Ecosystem,
    /// The ones the manifest names.
    pub direct: Vec<Dependency>,
    /// Every package of the lock file, the ones those bring included.
    pub total: usize,
    pub warnings: Vec<Warning>,
    /// The packages at exact versions, for the database of vulnerabilities.
    #[serde(skip)]
    pub packages: Vec<Package>,
}

/// A file that is there but could not be read: what it holds is unknown.
#[derive(Debug, Clone, Serialize)]
pub struct Unreadable {
    pub file: String,
    pub reason: String,
}

/// `path` written short for display: the home folder becomes `~`.
pub fn short(path: &std::path::Path, home: Option<&std::path::Path>) -> String {
    let full = path.to_string_lossy();
    let Some(home) = home.map(|home| home.to_string_lossy().into_owned()) else {
        return full.into_owned();
    };
    let home = home.trim_end_matches(['/', '\\']);
    match full.get(..home.len()) {
        Some(start)
            if !home.is_empty()
                && start.eq_ignore_ascii_case(home)
                && full[home.len()..].starts_with(['/', '\\']) =>
        {
            format!("~{}", &full[home.len()..])
        }
        _ => full.into_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn paths_under_the_home_folder_are_written_with_a_tilde() {
        let home = Path::new(r"C:\Users\ana");
        assert_eq!(
            short(Path::new(r"C:\Users\ana\.claude.json"), Some(home)),
            r"~\.claude.json"
        );
        assert_eq!(
            short(Path::new(r"C:\Users\ana2\x"), Some(home)),
            r"C:\Users\ana2\x"
        );
        assert_eq!(short(Path::new("/srv/x"), None), "/srv/x");
    }
}
