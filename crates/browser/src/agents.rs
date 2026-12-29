//! Telling each AI agent about a server of this app (the browser, or the
//! boards of DuckBord, or the tools to work with the other terminals), and
//! taking it back.
//!
//! An agent learns about an MCP server from its own configuration. Claude
//! Code has a command for that (`claude mcp add`); Gemini CLI, OpenCode and
//! GitHub Copilot CLI read a JSON file. Here is only text in and text out:
//! the entry of the server is added or removed and everything else in the
//! file stays as it was, in the same order. A file that is not plain JSON
//! (with comments, say) is left alone: the user is told instead.

use std::path::{Path, PathBuf};

use serde_json::{json, Map, Value};

use crate::{RELAY_ARG, SERVER_NAME};

/// An MCP server this app brings: `exe` started with `arg`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Server<'a> {
    /// Its name among the agent's servers.
    pub name: &'a str,
    pub exe: &'a str,
    pub arg: &'a str,
}

impl<'a> Server<'a> {
    /// The browser of the side panel: the app itself, `exe`.
    pub fn browser(exe: &'a str) -> Self {
        Self {
            name: SERVER_NAME,
            exe,
            arg: RELAY_ARG,
        }
    }
}

/// An agent whose configuration file lists its MCP servers.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileAgent {
    Gemini,
    OpenCode,
    Copilot,
}

impl FileAgent {
    pub const ALL: [FileAgent; 3] = [FileAgent::Gemini, FileAgent::OpenCode, FileAgent::Copilot];

    /// The name people know it by.
    pub fn name(self) -> &'static str {
        match self {
            FileAgent::Gemini => "Gemini CLI",
            FileAgent::OpenCode => "OpenCode",
            FileAgent::Copilot => "GitHub Copilot CLI",
        }
    }

    /// Its folder in the home folder: the agent is there when it is.
    pub fn folder(self, home: &Path) -> PathBuf {
        match self {
            FileAgent::Gemini => home.join(".gemini"),
            FileAgent::OpenCode => home.join(".config").join("opencode"),
            FileAgent::Copilot => home.join(".copilot"),
        }
    }

    /// The file where its MCP servers are listed, for the whole user.
    pub fn config_file(self, home: &Path) -> PathBuf {
        let folder = self.folder(home);
        match self {
            FileAgent::Gemini => folder.join("settings.json"),
            FileAgent::OpenCode => folder.join("opencode.json"),
            FileAgent::Copilot => folder.join("mcp-config.json"),
        }
    }

    /// The keys, from the top of the file, of the object that holds the
    /// servers. OpenCode moved them from `mcp` to `mcp.servers`: a file
    /// that already lists servers the old way keeps that way.
    fn servers_path(self, root: &Map<String, Value>) -> &'static [&'static str] {
        match self {
            FileAgent::Gemini | FileAgent::Copilot => &["mcpServers"],
            FileAgent::OpenCode => {
                let old_way = root
                    .get("mcp")
                    .and_then(Value::as_object)
                    .is_some_and(|mcp| {
                        !mcp.contains_key("servers")
                            && mcp.values().any(|server| server.get("type").is_some())
                    });
                if old_way {
                    &["mcp"]
                } else {
                    &["mcp", "servers"]
                }
            }
        }
    }

    /// The entry that starts `server`.
    fn entry(self, server: Server, old_way: bool) -> Value {
        let Server { exe, arg, .. } = server;
        match self {
            FileAgent::Gemini => json!({ "command": exe, "args": [arg] }),
            FileAgent::OpenCode if old_way => {
                json!({ "type": "local", "command": [exe, arg], "enabled": true })
            }
            FileAgent::OpenCode => json!({ "type": "local", "command": [exe, arg] }),
            FileAgent::Copilot => {
                json!({ "type": "local", "command": exe, "args": [arg], "tools": ["*"] })
            }
        }
    }
}

/// The object at `path` in `root`, made when missing.
fn servers_mut<'a>(
    root: &'a mut Map<String, Value>,
    path: &[&str],
) -> Result<&'a mut Map<String, Value>, ConfigError> {
    let mut object = root;
    for key in path {
        object = object
            .entry(*key)
            .or_insert_with(|| Value::Object(Map::new()))
            .as_object_mut()
            .ok_or(ConfigError::Unexpected)?;
    }
    Ok(object)
}

/// The object at `path` in `root`, if there is one.
fn servers<'a>(root: &'a Map<String, Value>, path: &[&str]) -> Option<&'a Map<String, Value>> {
    let mut object = root;
    for key in path {
        object = object.get(*key)?.as_object()?;
    }
    Some(object)
}

/// Why a configuration file was left as it was.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConfigError {
    /// Not plain JSON: comments, or a mistake. Changing it would lose them.
    NotJson,
    /// JSON, but not an object at the top, or its list of servers is not one.
    Unexpected,
}

/// `text`, the agent's configuration file (empty when there is none), with
/// `server` among its MCP servers. `None` when it is there already, as is.
pub fn with_server(
    agent: FileAgent,
    text: &str,
    server: Server,
) -> Result<Option<String>, ConfigError> {
    let mut root = parse(text)?;
    let path = agent.servers_path(&root);
    let entry = agent.entry(server, path.len() == 1 && agent == FileAgent::OpenCode);
    let servers = servers_mut(&mut root, path)?;
    if servers.get(server.name) == Some(&entry) {
        return Ok(None);
    }
    servers.insert(server.name.to_owned(), entry);
    Ok(Some(write(&root)))
}

/// `text` without the server `name` among its MCP servers. `None` when it was not
/// there. Nothing else is taken out, not even a list left empty.
pub fn without_server(
    agent: FileAgent,
    text: &str,
    name: &str,
) -> Result<Option<String>, ConfigError> {
    if text.trim().is_empty() {
        return Ok(None);
    }
    let mut root = parse(text)?;
    let path = agent.servers_path(&root);
    if servers(&root, path).is_none_or(|servers| !servers.contains_key(name)) {
        return Ok(None);
    }
    servers_mut(&mut root, path)?.shift_remove(name);
    Ok(Some(write(&root)))
}

/// Whether the server `name` is among the agent's MCP servers in `text`.
pub fn has_server(agent: FileAgent, text: &str, name: &str) -> bool {
    parse(text).is_ok_and(|root| {
        servers(&root, agent.servers_path(&root)).is_some_and(|servers| servers.contains_key(name))
    })
}

/// The arguments of `claude` that add `server` to Claude Code, for the user
/// (every project).
pub fn claude_add_args(server: Server) -> Vec<String> {
    [
        "mcp",
        "add",
        "--scope",
        "user",
        server.name,
        "--",
        server.exe,
        server.arg,
    ]
    .map(str::to_owned)
    .to_vec()
}

/// The arguments of `claude` that take the server `name` out of Claude Code.
pub fn claude_remove_args(name: &str) -> Vec<String> {
    ["mcp", "remove", "--scope", "user", name]
        .map(str::to_owned)
        .to_vec()
}

/// The arguments of `codex` that add `server` to Codex, for the user.
pub fn codex_add_args(server: Server) -> Vec<String> {
    ["mcp", "add", server.name, "--", server.exe, server.arg]
        .map(str::to_owned)
        .to_vec()
}

/// The arguments of `codex` that take the server `name` out of Codex.
pub fn codex_remove_args(name: &str) -> Vec<String> {
    ["mcp", "remove", name].map(str::to_owned).to_vec()
}

fn parse(text: &str) -> Result<Map<String, Value>, ConfigError> {
    if text.trim().is_empty() {
        return Ok(Map::new());
    }
    // A byte order mark is not part of the JSON.
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    match serde_json::from_str::<Value>(text) {
        Ok(Value::Object(root)) => Ok(root),
        Ok(_) => Err(ConfigError::Unexpected),
        Err(_) => Err(ConfigError::NotJson),
    }
}

fn write(root: &Map<String, Value>) -> String {
    let mut text = serde_json::to_string_pretty(root).unwrap_or_default();
    text.push('\n');
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXE: &str = r"C:\Program Files (x86)\Terminal_Duck\terminal-duck.exe";

    #[test]
    fn adds_the_browser_to_an_agent_without_a_file() {
        let text = with_server(FileAgent::Gemini, "", Server::browser(EXE))
            .unwrap()
            .unwrap();
        let root: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(root["mcpServers"][SERVER_NAME]["command"], EXE);
        assert_eq!(root["mcpServers"][SERVER_NAME]["args"], json!([RELAY_ARG]));
        assert!(has_server(FileAgent::Gemini, &text, SERVER_NAME));
    }

    #[test]
    fn keeps_everything_else_in_its_order() {
        let before = r#"{
  "theme": "Dracula",
  "mcpServers": {
    "github": { "command": "gh-mcp" }
  },
  "zzz": 1
}"#;
        let after = with_server(FileAgent::Gemini, before, Server::browser(EXE))
            .unwrap()
            .unwrap();
        let keys: Vec<_> = serde_json::from_str::<Map<String, Value>>(&after)
            .unwrap()
            .keys()
            .cloned()
            .collect();
        assert_eq!(keys, ["theme", "mcpServers", "zzz"]);
        let servers: Map<String, Value> = serde_json::from_value(
            serde_json::from_str::<Value>(&after).unwrap()["mcpServers"].clone(),
        )
        .unwrap();
        assert_eq!(servers.keys().collect::<Vec<_>>(), ["github", SERVER_NAME]);

        // Taken out, the file is as it was, but for the spacing.
        let back = without_server(FileAgent::Gemini, &after, SERVER_NAME)
            .unwrap()
            .unwrap();
        assert_eq!(
            serde_json::from_str::<Value>(&back).unwrap(),
            serde_json::from_str::<Value>(before).unwrap()
        );
    }

    #[test]
    fn each_agent_has_its_own_entry() {
        let open = with_server(FileAgent::OpenCode, "{}", Server::browser(EXE))
            .unwrap()
            .unwrap();
        let root: Value = serde_json::from_str(&open).unwrap();
        assert_eq!(root["mcp"]["servers"][SERVER_NAME]["type"], "local");
        assert_eq!(
            root["mcp"]["servers"][SERVER_NAME]["command"],
            json!([EXE, RELAY_ARG])
        );
        assert!(has_server(FileAgent::OpenCode, &open, SERVER_NAME));
        assert!(without_server(FileAgent::OpenCode, &open, SERVER_NAME)
            .unwrap()
            .is_some());

        // A file that lists its servers the old way keeps that way.
        let old = r#"{"mcp":{"github":{"type":"local","command":["gh-mcp"],"enabled":true}}}"#;
        let open = with_server(FileAgent::OpenCode, old, Server::browser(EXE))
            .unwrap()
            .unwrap();
        let root: Value = serde_json::from_str(&open).unwrap();
        assert_eq!(root["mcp"][SERVER_NAME]["enabled"], true);
        assert!(root["mcp"].get("servers").is_none());
        assert!(has_server(FileAgent::OpenCode, &open, SERVER_NAME));
        let back = without_server(FileAgent::OpenCode, &open, SERVER_NAME)
            .unwrap()
            .unwrap();
        assert_eq!(
            serde_json::from_str::<Value>(&back).unwrap(),
            serde_json::from_str::<Value>(old).unwrap()
        );

        let copilot = with_server(FileAgent::Copilot, "", Server::browser(EXE))
            .unwrap()
            .unwrap();
        let root: Value = serde_json::from_str(&copilot).unwrap();
        assert_eq!(root["mcpServers"][SERVER_NAME]["command"], EXE);
        assert_eq!(root["mcpServers"][SERVER_NAME]["tools"], json!(["*"]));
    }

    #[test]
    fn adding_twice_changes_nothing() {
        let once = with_server(FileAgent::Copilot, "", Server::browser(EXE))
            .unwrap()
            .unwrap();
        assert_eq!(
            with_server(FileAgent::Copilot, &once, Server::browser(EXE)).unwrap(),
            None
        );
        // Another place for the app: the entry is brought up to date.
        assert!(
            with_server(FileAgent::Copilot, &once, Server::browser(r"D:\td.exe"))
                .unwrap()
                .is_some()
        );
    }

    #[test]
    fn removing_what_is_not_there_changes_nothing() {
        assert_eq!(
            without_server(FileAgent::Gemini, "", SERVER_NAME).unwrap(),
            None
        );
        assert_eq!(
            without_server(FileAgent::Gemini, r#"{"a":1}"#, SERVER_NAME).unwrap(),
            None
        );
        assert_eq!(
            without_server(FileAgent::Gemini, r#"{"mcpServers":{"x":{}}}"#, SERVER_NAME).unwrap(),
            None
        );
    }

    #[test]
    fn a_file_it_cannot_read_is_left_alone() {
        let commented = "{\n  // my settings\n  \"theme\": \"x\"\n}";
        assert_eq!(
            with_server(FileAgent::Gemini, commented, Server::browser(EXE)),
            Err(ConfigError::NotJson)
        );
        assert_eq!(
            without_server(FileAgent::Gemini, commented, SERVER_NAME),
            Err(ConfigError::NotJson)
        );
        assert_eq!(
            with_server(FileAgent::Gemini, "[1,2]", Server::browser(EXE)),
            Err(ConfigError::Unexpected)
        );
        assert_eq!(
            with_server(
                FileAgent::Gemini,
                r#"{"mcpServers":[]}"#,
                Server::browser(EXE)
            ),
            Err(ConfigError::Unexpected)
        );
        assert!(!has_server(FileAgent::Gemini, commented, SERVER_NAME));
    }

    #[test]
    fn a_byte_order_mark_is_not_a_mistake() {
        let text = "\u{feff}{\"theme\":\"x\"}";
        assert!(with_server(FileAgent::Gemini, text, Server::browser(EXE))
            .unwrap()
            .is_some());
    }

    #[test]
    fn claude_code_is_told_with_its_own_command() {
        assert_eq!(
            claude_add_args(Server::browser(EXE)),
            [
                "mcp",
                "add",
                "--scope",
                "user",
                SERVER_NAME,
                "--",
                EXE,
                RELAY_ARG
            ]
        );
        assert_eq!(
            claude_remove_args(SERVER_NAME),
            ["mcp", "remove", "--scope", "user", SERVER_NAME]
        );
    }

    #[test]
    fn two_servers_of_this_app_live_side_by_side() {
        let boards = Server {
            name: "duckbord",
            exe: r"C:\app\duckbord.exe",
            arg: "mcp",
        };
        for agent in FileAgent::ALL {
            let one = with_server(agent, "", Server::browser(EXE))
                .unwrap()
                .unwrap();
            let both = with_server(agent, &one, boards).unwrap().unwrap();
            assert!(has_server(agent, &both, SERVER_NAME) && has_server(agent, &both, "duckbord"));
            assert_eq!(
                without_server(agent, &both, "duckbord").unwrap().unwrap(),
                one
            );
        }
        assert_eq!(
            codex_add_args(boards),
            ["mcp", "add", "duckbord", "--", boards.exe, "mcp"]
        );
        assert_eq!(codex_remove_args("duckbord"), ["mcp", "remove", "duckbord"]);
    }

    #[test]
    fn each_agent_keeps_its_file_in_its_folder() {
        let home = Path::new("/home/ana");
        assert_eq!(
            FileAgent::Gemini.config_file(home),
            Path::new("/home/ana/.gemini/settings.json")
        );
        assert_eq!(
            FileAgent::OpenCode.config_file(home),
            Path::new("/home/ana/.config/opencode/opencode.json")
        );
        assert_eq!(
            FileAgent::Copilot.config_file(home),
            Path::new("/home/ana/.copilot/mcp-config.json")
        );
    }
}
