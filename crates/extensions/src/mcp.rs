//! The MCP servers each AI agent lists in its configuration, read the way
//! each writes them:
//!
//! - Claude Code: `mcpServers` in `~/.claude.json` (for every project, and
//!   under `projects.<folder>` for one), and in `.mcp.json` of a project.
//! - Codex: `[mcp_servers.<name>]` in `~/.codex/config.toml`.
//! - Gemini CLI: `mcpServers` in `settings.json`, where `httpUrl` is an
//!   HTTP server and `url` one that streams events (SSE).
//! - OpenCode: `mcp.servers` (or `mcp`, written the old way), with the
//!   command and its arguments in one list.
//! - GitHub Copilot CLI: `mcpServers` in `~/.copilot/mcp-config.json`.

use std::path::Path;

use serde_json::{Map, Value};

/// One MCP server as its agent would start it.
#[derive(Debug, Clone, PartialEq)]
pub struct Server {
    pub name: String,
    pub transport: Transport,
    pub enabled: bool,
    /// The folder it runs in, as written.
    pub cwd: Option<String>,
}

/// How the agent reaches a server.
#[derive(Debug, Clone, PartialEq)]
pub enum Transport {
    /// A program the agent starts, spoken to through its input and output.
    Stdio {
        command: String,
        args: Vec<String>,
        /// Values as written: references like `${TOKEN}` stay so.
        env: Vec<(String, String)>,
    },
    /// An address. `sse`: the older kind that streams events.
    Http {
        url: String,
        headers: Vec<(String, String)>,
        sse: bool,
    },
}

/// How a file writes an address without `type`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Dialect {
    /// Claude Code, Copilot, Codex, OpenCode: `url` is HTTP.
    Plain,
    /// Gemini CLI: `httpUrl` is HTTP and `url` streams events (SSE).
    Gemini,
}

/// The servers of an object `{ "<name>": { … } }`.
pub fn servers_in(map: Option<&Value>, dialect: Dialect) -> Vec<Server> {
    let Some(map) = map.and_then(Value::as_object) else {
        return Vec::new();
    };
    map.iter()
        .filter_map(|(name, value)| server_of(name, value.as_object()?, dialect))
        .collect()
}

fn strings(value: Option<&Value>) -> Vec<String> {
    value
        .and_then(Value::as_array)
        .map(|list| {
            list.iter()
                .filter_map(|item| match item {
                    Value::String(text) => Some(text.clone()),
                    Value::Number(number) => Some(number.to_string()),
                    Value::Bool(flag) => Some(flag.to_string()),
                    _ => None,
                })
                .collect()
        })
        .unwrap_or_default()
}

fn pairs(value: Option<&Value>) -> Vec<(String, String)> {
    value
        .and_then(Value::as_object)
        .map(|map| {
            map.iter()
                .map(|(key, value)| {
                    let text = match value {
                        Value::String(text) => text.clone(),
                        other => other.to_string(),
                    };
                    (key.clone(), text)
                })
                .collect()
        })
        .unwrap_or_default()
}

fn server_of(name: &str, entry: &Map<String, Value>, dialect: Dialect) -> Option<Server> {
    let text = |key: &str| entry.get(key).and_then(Value::as_str).map(str::to_owned);
    let kind = text("type").unwrap_or_default().to_ascii_lowercase();
    let enabled = entry.get("disabled").and_then(Value::as_bool) != Some(true)
        && entry.get("enabled").and_then(Value::as_bool) != Some(false);
    let cwd = text("cwd");

    let transport = match entry.get("command") {
        Some(Value::String(command)) => Transport::Stdio {
            command: command.clone(),
            args: strings(entry.get("args")),
            env: env_of(entry),
        },
        // OpenCode writes the program and its arguments in one list.
        Some(Value::Array(_)) => {
            let mut words = strings(entry.get("command"));
            if words.is_empty() {
                return None;
            }
            let command = words.remove(0);
            words.extend(strings(entry.get("args")));
            Transport::Stdio {
                command,
                args: words,
                env: env_of(entry),
            }
        }
        _ => {
            let (url, sse) = match (text("httpUrl"), text("url").or_else(|| text("serverUrl"))) {
                (Some(url), _) => (url, false),
                (None, Some(url)) => {
                    let sse = kind == "sse" || (dialect == Dialect::Gemini && kind.is_empty());
                    (url, sse)
                }
                (None, None) => return None,
            };
            let mut headers = pairs(entry.get("headers"));
            // Codex.
            headers.extend(pairs(entry.get("http_headers")));
            if let Some(variable) = text("bearer_token_env_var") {
                headers.push((
                    "Authorization".to_owned(),
                    format!("Bearer ${{{variable}}}"),
                ));
            }
            Transport::Http { url, headers, sse }
        }
    };
    Some(Server {
        name: name.to_owned(),
        transport,
        enabled,
        cwd,
    })
}

fn env_of(entry: &Map<String, Value>) -> Vec<(String, String)> {
    let mut env = pairs(entry.get("env"));
    // OpenCode.
    env.extend(pairs(entry.get("environment")));
    env
}

/// The servers of `~/.claude.json`: those for every project, and those
/// for `project` only. With them, the servers of the project's `.mcp.json`
/// the user approved and refused, when the file says.
pub struct ClaudeJson {
    pub user: Vec<Server>,
    pub local: Vec<Server>,
    pub approved: Option<Vec<String>>,
    pub refused: Option<Vec<String>>,
}

/// Reads `~/.claude.json` (`root`) for `project`.
pub fn claude_json(root: &Value, project: Option<&Path>) -> ClaudeJson {
    let entry = project.and_then(|project| project_entry(root, project));
    let list = |key: &str| {
        entry
            .and_then(|entry| entry.get(key))
            .map(|value| strings(Some(value)))
    };
    ClaudeJson {
        user: servers_in(root.get("mcpServers"), Dialect::Plain),
        local: servers_in(
            entry.and_then(|entry| entry.get("mcpServers")),
            Dialect::Plain,
        ),
        approved: list("enabledMcpjsonServers"),
        refused: list("disabledMcpjsonServers"),
    }
}

/// The entry of `project` under `projects`: Claude Code names it by its
/// folder, with `/` on every system.
fn project_entry<'a>(root: &'a Value, project: &Path) -> Option<&'a Map<String, Value>> {
    let wanted = same_form(&project.to_string_lossy());
    root.get("projects")?
        .as_object()?
        .iter()
        .find(|(key, _)| same_form(key) == wanted)
        .and_then(|(_, value)| value.as_object())
}

fn same_form(path: &str) -> String {
    path.replace('\\', "/")
        .trim_end_matches('/')
        .to_ascii_lowercase()
}

/// The servers of Codex's `config.toml`.
pub fn codex_toml(text: &str) -> Result<Vec<Server>, String> {
    let value: toml::Value = toml::from_str(text).map_err(|error| error.message().to_owned())?;
    let value = serde_json::to_value(value).map_err(|error| error.to_string())?;
    Ok(servers_in(value.get("mcp_servers"), Dialect::Plain))
}

/// The servers of an OpenCode configuration.
pub fn opencode(root: &Value) -> Vec<Server> {
    let Some(mcp) = root.get("mcp").and_then(Value::as_object) else {
        return Vec::new();
    };
    if let Some(servers) = mcp.get("servers") {
        return servers_in(Some(servers), Dialect::Plain);
    }
    // The old way: the servers right under `mcp`, each with its `type`.
    mcp.iter()
        .filter_map(|(name, value)| {
            let entry = value.as_object()?;
            entry.get("type")?;
            server_of(name, entry, Dialect::Plain)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn stdio(command: &str, args: &[&str], env: &[(&str, &str)]) -> Transport {
        Transport::Stdio {
            command: command.to_owned(),
            args: args.iter().map(|arg| arg.to_string()).collect(),
            env: env
                .iter()
                .map(|(key, value)| (key.to_string(), value.to_string()))
                .collect(),
        }
    }

    #[test]
    fn claude_code_lists_servers_for_every_project_and_for_one() {
        let root = json!({
            "mcpServers": {
                "github": { "type": "stdio", "command": "npx", "args": ["-y", "@x/github"], "env": { "GITHUB_TOKEN": "${GITHUB_TOKEN}" } }
            },
            "projects": {
                "C:/work/app": {
                    "mcpServers": { "stripe": { "type": "http", "url": "https://mcp.stripe.com" } },
                    "enabledMcpjsonServers": ["db"],
                    "disabledMcpjsonServers": []
                },
                "C:/work/other": { "mcpServers": { "x": { "command": "x" } } }
            }
        });
        let found = claude_json(&root, Some(Path::new(r"C:\Work\App\")));
        assert_eq!(found.user.len(), 1);
        assert_eq!(
            found.user[0].transport,
            stdio(
                "npx",
                &["-y", "@x/github"],
                &[("GITHUB_TOKEN", "${GITHUB_TOKEN}")]
            )
        );
        assert_eq!(found.local.len(), 1);
        assert_eq!(
            found.local[0].transport,
            Transport::Http {
                url: "https://mcp.stripe.com".to_owned(),
                headers: vec![],
                sse: false
            }
        );
        assert_eq!(found.approved, Some(vec!["db".to_owned()]));
        assert_eq!(found.refused, Some(vec![]));
        let none = claude_json(&root, None);
        assert!(none.local.is_empty() && none.approved.is_none());
    }

    #[test]
    fn codex_writes_its_servers_in_toml() {
        let servers = codex_toml(
            r#"
model = "gpt-5"
[mcp_servers.docs]
command = "npx"
args = ["-y", "docs-mcp"]
enabled = false
[mcp_servers.docs.env]
LOG = "1"

[mcp_servers.board]
url = "http://127.0.0.1:7777/mcp"
bearer_token_env_var = "BOARD_TOKEN"
"#,
        )
        .unwrap();
        let docs = servers.iter().find(|s| s.name == "docs").unwrap();
        assert!(!docs.enabled);
        assert_eq!(
            docs.transport,
            stdio("npx", &["-y", "docs-mcp"], &[("LOG", "1")])
        );
        let board = servers.iter().find(|s| s.name == "board").unwrap();
        assert_eq!(
            board.transport,
            Transport::Http {
                url: "http://127.0.0.1:7777/mcp".to_owned(),
                headers: vec![(
                    "Authorization".to_owned(),
                    "Bearer ${BOARD_TOKEN}".to_owned()
                )],
                sse: false
            }
        );
        assert!(codex_toml("[[[").is_err());
    }

    #[test]
    fn gemini_tells_http_from_event_streams_by_the_key() {
        let servers = servers_in(
            Some(&json!({
                "a": { "httpUrl": "https://a.io/mcp", "headers": { "Authorization": "Bearer x" } },
                "b": { "url": "https://b.io/sse" },
                "c": { "command": "node", "args": ["${extensionPath}/s.js"], "cwd": "${extensionPath}" },
                "bad": "not an object"
            })),
            Dialect::Gemini,
        );
        assert_eq!(servers.len(), 3);
        let by = |name: &str| servers.iter().find(|server| server.name == name).unwrap();
        assert!(
            matches!(&by("a").transport, Transport::Http { sse: false, headers, .. } if headers.len() == 1)
        );
        assert!(matches!(
            &by("b").transport,
            Transport::Http { sse: true, .. }
        ));
        assert_eq!(by("c").cwd.as_deref(), Some("${extensionPath}"));
    }

    #[test]
    fn opencode_writes_the_command_in_one_list_both_ways() {
        let new = opencode(&json!({ "mcp": { "servers": {
            "everything": { "type": "local", "command": ["npx", "-y", "srv"], "environment": { "K": "{env:K}" } },
            "remote": { "type": "remote", "url": "https://r.io", "disabled": true }
        }}}));
        let by = |name: &str| new.iter().find(|server| server.name == name).unwrap();
        assert_eq!(
            by("everything").transport,
            stdio("npx", &["-y", "srv"], &[("K", "{env:K}")])
        );
        assert!(!by("remote").enabled);
        let old = opencode(&json!({ "mcp": {
            "x": { "type": "local", "command": ["x"], "enabled": true },
            "notes": "ignored"
        }}));
        assert_eq!(old.len(), 1);
        assert_eq!(old[0].transport, stdio("x", &[], &[]));
    }

    #[test]
    fn copilot_and_claude_write_the_kind_of_server() {
        let servers = servers_in(
            Some(&json!({
                "local": { "type": "local", "command": "uvx", "args": ["srv"], "tools": ["*"] },
                "events": { "type": "sse", "url": "https://e.io/sse" }
            })),
            Dialect::Plain,
        );
        let by = |name: &str| {
            &servers
                .iter()
                .find(|server| server.name == name)
                .unwrap()
                .transport
        };
        assert_eq!(by("local"), &stdio("uvx", &["srv"], &[]));
        assert!(matches!(by("events"), Transport::Http { sse: true, .. }));
    }
}
