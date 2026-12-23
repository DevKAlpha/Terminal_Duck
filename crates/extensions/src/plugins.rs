//! Plugins, marketplaces and extensions of the AI agents:
//!
//! - Claude Code keeps in `~/.claude/plugins/` what it installed
//!   (`installed_plugins.json`) and the marketplaces it fetched them from
//!   (`known_marketplaces.json`); `enabledPlugins` in its settings says
//!   which are on.
//! - Gemini CLI keeps each extension in `~/.gemini/extensions/<name>/`,
//!   with `gemini-extension.json` and, when it installed it,
//!   `.gemini-extension-install.json` with where it came from.
//! - OpenCode lists packages and folders in `plugins` (`plugin` before).

use std::collections::BTreeMap;

use serde_json::Value;

use crate::risk::{is_exact, split_npm};
use crate::{Ecosystem, Level, Package, Warning};

/// Where a plugin or a marketplace came from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Source {
    /// `owner/repo` on GitHub.
    GitHub(String),
    /// Another Git address.
    Git(String),
    /// A file to download.
    Url(String),
    /// A folder or a file of this machine.
    Local(String),
    /// A package of npm, as written (`@scope/name@1.2.3`).
    Npm(String),
    Unknown,
}

impl Source {
    /// The `source` object of a marketplace or of a plugin entry.
    pub fn of(value: Option<&Value>) -> Source {
        let Some(value) = value else {
            return Source::Unknown;
        };
        if let Some(text) = value.as_str() {
            return if text.contains("://") {
                Source::Git(text.to_owned())
            } else if text.starts_with('.') || text.contains(['\\', ':']) || text.starts_with('/') {
                Source::Local(text.to_owned())
            } else if text.matches('/').count() == 1 {
                Source::GitHub(text.to_owned())
            } else {
                Source::Unknown
            };
        }
        let text = |key: &str| value.get(key).and_then(Value::as_str).map(str::to_owned);
        match text("source").or_else(|| text("type")).as_deref() {
            Some("github") => text("repo").map(Source::GitHub).unwrap_or(Source::Unknown),
            Some("git") => text("url").map(Source::Git).unwrap_or(Source::Unknown),
            Some("url") => text("url").map(Source::Url).unwrap_or(Source::Unknown),
            Some("directory") | Some("file") | Some("local") | Some("link") => text("path")
                .or_else(|| text("source"))
                .map(Source::Local)
                .unwrap_or_else(|| Source::Local(String::new())),
            Some("npm") => {
                let package = text("package").unwrap_or_default();
                let package = match text("version") {
                    Some(version) if split_npm(&package).1.is_none() => {
                        format!("{package}@{version}")
                    }
                    _ => package,
                };
                Source::Npm(package)
            }
            _ => Source::Unknown,
        }
    }

    /// How it is written to the user: `github:owner/repo`, `npm:name`…
    pub fn describe(&self) -> Option<String> {
        match self {
            Source::GitHub(repo) => Some(format!("github:{repo}")),
            Source::Git(url) | Source::Url(url) => Some(crate::risk::masked_url(url)),
            Source::Local(path) => Some(path.clone()),
            Source::Npm(package) => Some(format!("npm:{package}")),
            Source::Unknown => None,
        }
    }

    /// Whether Anthropic publishes it: its official marketplaces live in
    /// the `anthropics` organization on GitHub.
    pub fn is_anthropic(&self) -> bool {
        match self {
            Source::GitHub(repo) => repo.to_ascii_lowercase().starts_with("anthropics/"),
            Source::Git(url) => url
                .to_ascii_lowercase()
                .starts_with("https://github.com/anthropics/"),
            _ => false,
        }
    }

    /// What deserves a look in where it came from.
    pub fn warnings(&self) -> Vec<Warning> {
        match self {
            Source::Git(url) | Source::Url(url)
                if url.to_ascii_lowercase().starts_with("http://")
                    || url.to_ascii_lowercase().starts_with("git://") =>
            {
                vec![Warning::new(Level::Warning, "insecure_source")]
            }
            Source::Local(_) => vec![Warning::new(Level::Info, "local_source")],
            Source::Npm(package) if !split_npm(package).1.is_some_and(is_exact) => {
                vec![Warning::about(
                    Level::Warning,
                    "unpinned_package",
                    package.clone(),
                )]
            }
            Source::Unknown => vec![Warning::new(Level::Info, "unknown_source")],
            _ if self.is_anthropic() => Vec::new(),
            _ => vec![Warning::new(Level::Info, "third_party_source")],
        }
    }

    /// The package at its exact version, for the database of
    /// vulnerabilities.
    pub fn package(&self) -> Option<Package> {
        let Source::Npm(spec) = self else {
            return None;
        };
        let (name, version) = split_npm(spec);
        let version = version.filter(|version| is_exact(version))?;
        Some(Package {
            ecosystem: Ecosystem::Npm,
            name: name.to_owned(),
            version: version.to_owned(),
        })
    }
}

/// One install of a plugin of Claude Code.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Installed {
    /// `name@marketplace`.
    pub id: String,
    pub scope: String,
    pub install_path: Option<String>,
    pub version: Option<String>,
    pub project_path: Option<String>,
}

impl Installed {
    pub fn name(&self) -> &str {
        self.id.split('@').next().unwrap_or(&self.id)
    }

    pub fn marketplace(&self) -> Option<&str> {
        self.id.split_once('@').map(|(_, market)| market)
    }
}

/// The installs of `installed_plugins.json`: `plugins` maps each
/// `name@marketplace` to its installs (one object, in its first version).
pub fn installed(root: &Value) -> Vec<Installed> {
    let Some(plugins) = root.get("plugins").and_then(Value::as_object) else {
        return Vec::new();
    };
    let mut found = Vec::new();
    for (id, installs) in plugins {
        let installs: Vec<&Value> = match installs {
            Value::Array(list) => list.iter().collect(),
            Value::Object(_) => vec![installs],
            _ => continue,
        };
        for install in installs {
            let text = |key: &str| install.get(key).and_then(Value::as_str).map(str::to_owned);
            found.push(Installed {
                id: id.clone(),
                scope: text("scope").unwrap_or_else(|| "user".to_owned()),
                install_path: text("installPath"),
                version: text("version"),
                project_path: text("projectPath"),
            });
        }
    }
    found
}

/// The marketplaces of `known_marketplaces.json`, by name.
pub fn marketplaces(root: &Value) -> BTreeMap<String, Source> {
    root.as_object()
        .map(|map| {
            map.iter()
                .map(|(name, entry)| (name.clone(), Source::of(entry.get("source"))))
                .collect()
        })
        .unwrap_or_default()
}

/// Which plugins the settings turn on or off (`enabledPlugins`).
pub fn enabled_plugins(settings: &Value) -> BTreeMap<String, bool> {
    settings
        .get("enabledPlugins")
        .and_then(Value::as_object)
        .map(|map| {
            map.iter()
                .filter_map(|(id, on)| Some((id.clone(), on.as_bool()?)))
                .collect()
        })
        .unwrap_or_default()
}

/// What a manifest says of itself: `plugin.json` of Claude Code, or
/// `gemini-extension.json`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Manifest {
    pub name: Option<String>,
    pub version: Option<String>,
    pub description: Option<String>,
    pub author: Option<String>,
}

pub fn manifest(root: &Value) -> Manifest {
    let text = |key: &str| root.get(key).and_then(Value::as_str).map(str::to_owned);
    Manifest {
        name: text("name"),
        version: text("version"),
        description: text("description"),
        author: root
            .get("author")
            .and_then(|author| author.as_str().or_else(|| author.get("name")?.as_str()))
            .map(str::to_owned),
    }
}

/// A plugin of OpenCode, as its configuration names it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpencodePlugin {
    pub spec: String,
    pub source: Source,
}

/// The plugins an OpenCode configuration names, in `plugins` or `plugin`.
pub fn opencode_plugins(root: &Value) -> Vec<OpencodePlugin> {
    ["plugins", "plugin"]
        .iter()
        .filter_map(|key| root.get(*key)?.as_array())
        .flatten()
        .filter_map(|entry| {
            let spec = entry
                .as_str()
                .or_else(|| entry.get("package")?.as_str())?
                .to_owned();
            let source = if spec.starts_with("file:")
                || spec.starts_with('.')
                || spec.starts_with('/')
                || spec.contains('\\')
                || spec.get(1..3) == Some(":\\")
                || spec.get(1..3) == Some(":/")
            {
                Source::Local(spec.clone())
            } else if spec.contains("://") {
                Source::Git(spec.clone())
            } else {
                Source::Npm(spec.clone())
            };
            Some(OpencodePlugin { spec, source })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn installs_of_claude_code_are_read_in_both_shapes() {
        let found = installed(&json!({
            "version": 2,
            "plugins": {
                "formatter@acme": [
                    { "scope": "user", "installPath": "C:/p/cache/acme/formatter/1.0.0", "version": "1.0.0" },
                    { "scope": "project", "projectPath": "C:/work/app", "version": "1.1.0" }
                ],
                "old@market": { "version": "0.1.0", "installPath": "/x" }
            }
        }));
        assert_eq!(found.len(), 3);
        assert_eq!(found[0].name(), "formatter");
        assert_eq!(found[0].marketplace(), Some("acme"));
        assert_eq!(found[1].project_path.as_deref(), Some("C:/work/app"));
        assert_eq!(found[2].scope, "user");
    }

    #[test]
    fn where_a_plugin_came_from_is_told_and_weighed() {
        let markets = marketplaces(&json!({
            "official": { "source": { "source": "github", "repo": "anthropics/claude-plugins-official" } },
            "acme": { "source": { "source": "git", "url": "http://git.acme.io/plugins.git" } },
            "mine": { "source": { "source": "directory", "path": "D:/plugins" } },
            "pkg": { "source": { "source": "npm", "package": "@acme/x", "version": "^2.0.0" } }
        }));
        assert!(markets["official"].warnings().is_empty());
        assert_eq!(
            markets["official"].describe().as_deref(),
            Some("github:anthropics/claude-plugins-official")
        );
        assert_eq!(
            markets["acme"].warnings(),
            vec![Warning::new(Level::Warning, "insecure_source")]
        );
        assert_eq!(
            markets["mine"].warnings(),
            vec![Warning::new(Level::Info, "local_source")]
        );
        assert_eq!(
            markets["pkg"].warnings(),
            vec![Warning::about(
                Level::Warning,
                "unpinned_package",
                "@acme/x@^2.0.0"
            )]
        );
        assert_eq!(
            Source::GitHub("someone/plugins".into()).warnings(),
            vec![Warning::new(Level::Info, "third_party_source")]
        );
        assert_eq!(
            Source::Npm("@acme/x@1.2.3".into())
                .package()
                .map(|p| p.version),
            Some("1.2.3".into())
        );
    }

    #[test]
    fn the_settings_say_which_plugins_are_on() {
        let on = enabled_plugins(
            &json!({ "enabledPlugins": { "a@m": true, "b@m": false, "c@m": "?" } }),
        );
        assert_eq!(on.get("a@m"), Some(&true));
        assert_eq!(on.get("b@m"), Some(&false));
        assert_eq!(on.get("c@m"), None);
    }

    #[test]
    fn manifests_say_their_name_version_and_author() {
        let found =
            manifest(&json!({ "name": "x", "version": "1.0", "author": { "name": "Ana" } }));
        assert_eq!(found.author.as_deref(), Some("Ana"));
        assert_eq!(
            manifest(&json!({ "author": "Bo" })).author.as_deref(),
            Some("Bo")
        );
    }

    #[test]
    fn plugins_of_opencode_are_packages_or_folders() {
        let found = opencode_plugins(&json!({
            "plugins": ["opencode-acme@1.2.0", "./plugins/local", { "package": "@acme/p", "options": {} }],
            "plugin": ["file:///home/me/p", "C:\\p\\x"]
        }));
        let sources: Vec<_> = found.iter().map(|plugin| &plugin.source).collect();
        assert_eq!(
            sources,
            vec![
                &Source::Npm("opencode-acme@1.2.0".into()),
                &Source::Local("./plugins/local".into()),
                &Source::Npm("@acme/p".into()),
                &Source::Local("file:///home/me/p".into()),
                &Source::Local("C:\\p\\x".into()),
            ]
        );
    }
}
