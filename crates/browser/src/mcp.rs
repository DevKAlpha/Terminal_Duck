//! The browser as an MCP server: the tools an agent sees, and the JSON-RPC
//! messages that carry them, one JSON object per line as in MCP over stdio.
//!
//! The tool descriptions and what they answer are in English: they are read
//! by the agent, not by the user.

use serde_json::{json, Value};

/// Versions of the protocol spoken here, newest first.
const VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

/// How long `browser_wait` may wait, in seconds.
pub const MAX_WAIT_SECONDS: f64 = 10.0;

/// What an agent asks the browser to do.
#[derive(Debug, Clone, PartialEq)]
pub enum Action {
    /// A new tab, at `url`.
    Open { url: String },
    /// The agent's tab goes to `url`.
    Navigate { url: String },
    /// Read the page: its text and what can be clicked or typed into.
    Snapshot,
    /// Click the element `target` (a ref from the snapshot).
    Click { target: String },
    /// Type `text` into the element `target`, replacing what it holds.
    Type {
        target: String,
        text: String,
        submit: bool,
    },
    /// Press one key, such as `Enter` or `ArrowDown`.
    PressKey { key: String },
    /// Scroll by `pages` screens, down or up.
    Scroll { down: bool, pages: f64 },
    /// A picture of what is on screen.
    Screenshot,
    /// The previous page.
    Back,
    /// Wait for the page, at most `MAX_WAIT_SECONDS`.
    Wait { seconds: f64 },
}

/// What the browser answers.
#[derive(Debug, Clone, PartialEq)]
pub enum Reply {
    Text(String),
    /// A picture of the page (JPEG, in base64) and a line about it.
    Picture {
        text: String,
        jpeg_base64: String,
    },
    /// The action did not happen, and why: the agent reads it.
    Failed(String),
}

/// Whatever drives the browser for one agent.
pub trait Browser {
    /// Does `action` for the agent that calls itself `agent`.
    fn act(&mut self, action: Action, agent: &str) -> Reply;
}

/// One agent's conversation with the browser.
#[derive(Debug, Default)]
pub struct Conversation {
    /// The agent's name for itself, from `initialize`.
    agent: String,
}

impl Conversation {
    /// The agent's name for itself, empty before `initialize`.
    pub fn agent(&self) -> &str {
        &self.agent
    }

    /// The answer to `message`, or `None` when it is a notification or an
    /// answer, which get none.
    pub fn answer(&mut self, message: &Value, browser: &mut dyn Browser) -> Option<Value> {
        let id = message.get("id").filter(|id| !id.is_null())?.clone();
        let Some(method) = message.get("method").and_then(Value::as_str) else {
            // An answer to something this side never asks.
            return None;
        };
        let params = message.get("params").cloned().unwrap_or(Value::Null);
        let result = match method {
            "initialize" => Ok(self.initialize(&params)),
            "ping" => Ok(json!({})),
            "tools/list" => Ok(json!({ "tools": tools() })),
            "tools/call" => Ok(self.call(&params, browser)),
            _ => Err((-32601, format!("Method not found: {method}"))),
        };
        Some(match result {
            Ok(result) => json!({ "jsonrpc": "2.0", "id": id, "result": result }),
            Err((code, text)) => {
                json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": text } })
            }
        })
    }

    fn initialize(&mut self, params: &Value) -> Value {
        self.agent = params
            .pointer("/clientInfo/name")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .chars()
            .take(64)
            .collect();
        let asked = params.get("protocolVersion").and_then(Value::as_str);
        let version = asked
            .filter(|asked| VERSIONS.contains(asked))
            .unwrap_or(VERSIONS[0]);
        json!({
            "protocolVersion": version,
            "capabilities": { "tools": { "listChanged": false } },
            "serverInfo": { "name": crate::SERVER_NAME, "version": env!("CARGO_PKG_VERSION") },
            "instructions": "A web browser shown to the user in the side panel of Terminal_Duck. \
                Use it when a task needs a web page: open it with browser_open, read it with \
                browser_snapshot, and act on it with browser_click and browser_type using the \
                refs from the latest snapshot. It browses in a private profile with none of the \
                user's accounts. The user watches, and can stop you at any time.",
        })
    }

    fn call(&mut self, params: &Value, browser: &mut dyn Browser) -> Value {
        let name = params
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let empty = json!({});
        let args = params.get("arguments").unwrap_or(&empty);
        let reply = match parse_action(name, args) {
            Ok(action) => browser.act(action, &self.agent),
            Err(problem) => Reply::Failed(problem),
        };
        tool_result(reply)
    }
}

/// The result of a tool call, as MCP has it.
pub fn tool_result(reply: Reply) -> Value {
    match reply {
        Reply::Text(text) => json!({ "content": [{ "type": "text", "text": text }] }),
        Reply::Picture { text, jpeg_base64 } => json!({
            "content": [
                { "type": "text", "text": text },
                { "type": "image", "data": jpeg_base64, "mimeType": "image/jpeg" },
            ]
        }),
        Reply::Failed(text) => {
            json!({ "content": [{ "type": "text", "text": text }], "isError": true })
        }
    }
}

/// The answer to a line that is not JSON.
pub fn parse_error() -> Value {
    json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "Parse error" } })
}

/// The action a call to the tool `name` with `args` asks for.
pub fn parse_action(name: &str, args: &Value) -> Result<Action, String> {
    let text = |key: &str| -> Result<String, String> {
        args.get(key)
            .and_then(Value::as_str)
            .map(str::to_owned)
            .ok_or_else(|| format!("{name} needs the argument `{key}` (a string)."))
    };
    let number = |key: &str, default: f64| args.get(key).and_then(Value::as_f64).unwrap_or(default);
    Ok(match name {
        "browser_open" => Action::Open { url: text("url")? },
        "browser_navigate" => Action::Navigate { url: text("url")? },
        "browser_snapshot" => Action::Snapshot,
        "browser_click" => Action::Click {
            target: text("ref")?,
        },
        "browser_type" => Action::Type {
            target: text("ref")?,
            text: text("text")?,
            submit: args.get("submit").and_then(Value::as_bool).unwrap_or(false),
        },
        "browser_press_key" => Action::PressKey { key: text("key")? },
        "browser_scroll" => Action::Scroll {
            down: args.get("direction").and_then(Value::as_str) != Some("up"),
            pages: number("pages", 1.0).clamp(0.1, 10.0),
        },
        "browser_screenshot" => Action::Screenshot,
        "browser_back" => Action::Back,
        "browser_wait" => Action::Wait {
            seconds: number("seconds", 1.0).clamp(0.0, MAX_WAIT_SECONDS),
        },
        _ => return Err(format!("There is no tool called {name}.")),
    })
}

/// The tools, as `tools/list` gives them.
pub fn tools() -> Value {
    let none = json!({ "type": "object", "properties": {} });
    let url = json!({
        "type": "object",
        "properties": { "url": { "type": "string", "description": "An http or https address." } },
        "required": ["url"],
    });
    let target = json!({
        "type": "string",
        "description": "The ref of the element, such as e12, from the latest browser_snapshot.",
    });
    json!([
        {
            "name": "browser_open",
            "description": "Open a web page in a new tab of the browser the user watches in the side panel, and read it. Only http and https addresses.",
            "inputSchema": url,
        },
        {
            "name": "browser_navigate",
            "description": "Go to a web page in your current tab, and read it.",
            "inputSchema": url,
        },
        {
            "name": "browser_snapshot",
            "description": "Read your current tab: title, address, visible text, and the elements you can click or type into, each with a ref.",
            "inputSchema": none,
        },
        {
            "name": "browser_click",
            "description": "Click an element of the page. The user sees your pointer move to it.",
            "inputSchema": {
                "type": "object",
                "properties": { "ref": target },
                "required": ["ref"],
            },
        },
        {
            "name": "browser_type",
            "description": "Type text into a field of the page, replacing what it holds. With submit, press Enter afterwards.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "ref": target,
                    "text": { "type": "string" },
                    "submit": { "type": "boolean", "description": "Press Enter after typing." },
                },
                "required": ["ref", "text"],
            },
        },
        {
            "name": "browser_press_key",
            "description": "Press one key in the page: Enter, Tab, Escape, Backspace, Delete, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Home, End, PageUp, PageDown, Space, or a single character.",
            "inputSchema": {
                "type": "object",
                "properties": { "key": { "type": "string" } },
                "required": ["key"],
            },
        },
        {
            "name": "browser_scroll",
            "description": "Scroll the page by screens.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "direction": { "type": "string", "enum": ["down", "up"] },
                    "pages": { "type": "number", "description": "Screens to scroll, 1 by default." },
                },
            },
        },
        {
            "name": "browser_screenshot",
            "description": "Take a picture of what the tab shows now.",
            "inputSchema": none,
        },
        {
            "name": "browser_back",
            "description": "Go back to the previous page of your tab.",
            "inputSchema": none,
        },
        {
            "name": "browser_wait",
            "description": "Wait for the page to finish something, then read it again. At most 10 seconds.",
            "inputSchema": {
                "type": "object",
                "properties": { "seconds": { "type": "number" } },
            },
        },
    ])
}

/// The name and colour an agent is shown with, from its name for itself in
/// `initialize`. The colours are those of its terminal tab.
pub fn agent_look(client: &str) -> (String, &'static str) {
    let lower = client.to_ascii_lowercase();
    let known = [
        ("claude", "Claude Code", "#d97757"),
        ("gemini", "Gemini CLI", "#4796e3"),
        ("opencode", "OpenCode", "#06b6d4"),
        ("copilot", "GitHub Copilot CLI", "#8957e5"),
        ("codex", "Codex", "#10a37f"),
    ];
    for (word, name, colour) in known {
        if lower.contains(word) {
            return (name.to_owned(), colour);
        }
    }
    let name: String = client.trim().chars().take(32).collect();
    (
        if name.is_empty() {
            "Agente".to_owned()
        } else {
            name
        },
        "#facc15",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A browser that says what it was asked.
    #[derive(Default)]
    struct Echo {
        seen: Vec<(Action, String)>,
    }

    impl Browser for Echo {
        fn act(&mut self, action: Action, agent: &str) -> Reply {
            self.seen.push((action.clone(), agent.to_owned()));
            match action {
                Action::Screenshot => Reply::Picture {
                    text: "picture".into(),
                    jpeg_base64: "AAAA".into(),
                },
                Action::Back => Reply::Failed("no page before".into()),
                _ => Reply::Text("done".into()),
            }
        }
    }

    fn ask(conversation: &mut Conversation, browser: &mut Echo, message: Value) -> Option<Value> {
        conversation.answer(&message, browser)
    }

    #[test]
    fn introduces_itself_in_the_agents_version() {
        let mut talk = Conversation::default();
        let mut browser = Echo::default();
        let answer = ask(
            &mut talk,
            &mut browser,
            json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
                "protocolVersion": "2025-03-26",
                "clientInfo": { "name": "claude-code", "version": "2.1" },
                "capabilities": {},
            }}),
        )
        .unwrap();
        assert_eq!(answer["id"], 1);
        assert_eq!(answer["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(answer["result"]["serverInfo"]["name"], crate::SERVER_NAME);
        assert!(answer["result"]["capabilities"]["tools"].is_object());
        assert_eq!(talk.agent(), "claude-code");

        // A version it does not know gets the newest.
        let answer = ask(
            &mut talk,
            &mut browser,
            json!({ "jsonrpc": "2.0", "id": 2, "method": "initialize", "params": { "protocolVersion": "1999-01-01" } }),
        )
        .unwrap();
        assert_eq!(answer["result"]["protocolVersion"], VERSIONS[0]);
    }

    #[test]
    fn notifications_get_no_answer() {
        let mut talk = Conversation::default();
        let mut browser = Echo::default();
        let note = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
        assert_eq!(ask(&mut talk, &mut browser, note), None);
        let answer_to_us = json!({ "jsonrpc": "2.0", "id": 4, "result": {} });
        assert_eq!(ask(&mut talk, &mut browser, answer_to_us), None);
    }

    #[test]
    fn lists_its_tools() {
        let mut talk = Conversation::default();
        let answer = ask(
            &mut talk,
            &mut Echo::default(),
            json!({ "jsonrpc": "2.0", "id": "a", "method": "tools/list" }),
        )
        .unwrap();
        let names: Vec<_> = answer["result"]["tools"]
            .as_array()
            .unwrap()
            .iter()
            .map(|tool| tool["name"].as_str().unwrap().to_owned())
            .collect();
        assert!(names.contains(&"browser_open".to_owned()));
        assert!(names.contains(&"browser_click".to_owned()));
        // Every tool listed can be called.
        for tool in answer["result"]["tools"].as_array().unwrap() {
            let name = tool["name"].as_str().unwrap();
            let args =
                json!({ "url": "https://example.com", "ref": "e1", "text": "x", "key": "Enter" });
            assert!(parse_action(name, &args).is_ok(), "{name}");
            assert_eq!(tool["inputSchema"]["type"], "object", "{name}");
        }
    }

    #[test]
    fn calls_reach_the_browser_with_the_agents_name() {
        let mut talk = Conversation::default();
        let mut browser = Echo::default();
        ask(
            &mut talk,
            &mut browser,
            json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "clientInfo": { "name": "gemini-cli" } } }),
        );
        let answer = ask(
            &mut talk,
            &mut browser,
            json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {
                "name": "browser_type", "arguments": { "ref": "e3", "text": "patos", "submit": true }
            }}),
        )
        .unwrap();
        assert_eq!(answer["result"]["content"][0]["text"], "done");
        assert_eq!(answer["result"].get("isError"), None);
        assert_eq!(
            browser.seen,
            [(
                Action::Type {
                    target: "e3".into(),
                    text: "patos".into(),
                    submit: true
                },
                "gemini-cli".to_owned()
            )]
        );
    }

    #[test]
    fn pictures_and_failures_are_told_apart() {
        let mut talk = Conversation::default();
        let mut browser = Echo::default();
        let picture = ask(
            &mut talk,
            &mut browser,
            json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": "browser_screenshot" } }),
        )
        .unwrap();
        assert_eq!(picture["result"]["content"][1]["type"], "image");
        assert_eq!(picture["result"]["content"][1]["mimeType"], "image/jpeg");

        let failed = ask(
            &mut talk,
            &mut browser,
            json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": { "name": "browser_back" } }),
        )
        .unwrap();
        assert_eq!(failed["result"]["isError"], true);
    }

    #[test]
    fn a_bad_call_is_a_failed_tool_not_a_broken_conversation() {
        let mut talk = Conversation::default();
        let mut browser = Echo::default();
        for params in [
            json!({ "name": "browser_click", "arguments": {} }),
            json!({ "name": "browser_open", "arguments": { "url": 5 } }),
            json!({ "name": "rm_rf", "arguments": {} }),
        ] {
            let answer = ask(
                &mut talk,
                &mut browser,
                json!({ "jsonrpc": "2.0", "id": 9, "method": "tools/call", "params": params }),
            )
            .unwrap();
            assert_eq!(answer["result"]["isError"], true);
        }
        assert!(browser.seen.is_empty());

        let unknown = ask(
            &mut talk,
            &mut browser,
            json!({ "jsonrpc": "2.0", "id": 3, "method": "resources/list" }),
        )
        .unwrap();
        assert_eq!(unknown["error"]["code"], -32601);
    }

    #[test]
    fn waits_and_scrolls_stay_within_limits() {
        assert_eq!(
            parse_action("browser_wait", &json!({ "seconds": 600 })),
            Ok(Action::Wait {
                seconds: MAX_WAIT_SECONDS
            })
        );
        assert_eq!(
            parse_action("browser_scroll", &json!({ "direction": "up", "pages": 50 })),
            Ok(Action::Scroll {
                down: false,
                pages: 10.0
            })
        );
        assert_eq!(
            parse_action("browser_scroll", &json!({})),
            Ok(Action::Scroll {
                down: true,
                pages: 1.0
            })
        );
    }

    #[test]
    fn each_agent_has_its_name_and_colour() {
        assert_eq!(
            agent_look("claude-code"),
            ("Claude Code".to_owned(), "#d97757")
        );
        assert_eq!(agent_look("gemini-cli-mcp-client").0, "Gemini CLI");
        assert_eq!(agent_look("opencode").0, "OpenCode");
        assert_eq!(agent_look("GitHub Copilot").0, "GitHub Copilot CLI");
        assert_eq!(
            agent_look("mystery-bot"),
            ("mystery-bot".to_owned(), "#facc15")
        );
        assert_eq!(agent_look("").0, "Agente");
    }
}
