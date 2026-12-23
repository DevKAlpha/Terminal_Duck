//! Trying an MCP server: what to say to it and how to read its answers.
//! The app starts the server (or reaches its address) only when the user
//! asks, says hello (`initialize`) and asks for its tools (`tools/list`);
//! here are the messages and how to read the replies.

use std::path::PathBuf;

use serde::Serialize;
use serde_json::{json, Value};

use crate::mcp::Transport;

/// The version of the protocol the app speaks when it says hello.
pub const PROTOCOL_VERSION: &str = "2025-06-18";
/// How long a server may take: one started with `npx` may first download.
pub const TIMEOUT_SECS: u64 = 45;
/// Pages of tools read at most.
pub const MAX_PAGES: usize = 5;

/// Everything needed to start a server the way its agent would. It holds
/// the values of its variables and headers: it never leaves the app's
/// process.
#[derive(Debug, Clone)]
pub struct ProbeSpec {
    pub transport: Transport,
    pub cwd: Option<PathBuf>,
    /// Values the agent fills in itself: `CLAUDE_PLUGIN_ROOT`,
    /// `extensionPath`…
    pub vars: Vec<(String, String)>,
}

/// What trying a server found.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Probe {
    pub ok: bool,
    /// `answers`, `streams`, `needs_login`, `no_answer`, `exited`,
    /// `not_started`, `refused`, `http_error` or `unreachable`.
    pub code: &'static str,
    /// Its name and version, as it says them.
    pub server: Option<String>,
    pub tools: Vec<String>,
    /// What went wrong, in its own words (keys masked).
    pub detail: Option<String>,
}

impl Probe {
    pub fn failed(code: &'static str, detail: Option<String>) -> Self {
        Self {
            ok: false,
            code,
            server: None,
            tools: Vec::new(),
            detail: detail.map(|text| mask_text(&text)),
        }
    }
}

/// `text` with every word that looks like a key masked.
pub fn mask_text(text: &str) -> String {
    let text: String = text.chars().take(600).collect();
    text.split_inclusive(char::is_whitespace)
        .map(|word| {
            let trimmed = word.trim_end();
            let masked = crate::risk::masked(trimmed);
            format!("{masked}{}", &word[trimmed.len()..])
        })
        .collect()
}

/// Hello: who the app is and what it speaks.
pub fn initialize(id: u64) -> String {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "method": "initialize",
        "params": {
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": {},
            "clientInfo": { "name": "Terminal_Duck", "version": env!("CARGO_PKG_VERSION") }
        }
    })
    .to_string()
}

/// The note that follows the answer to hello.
pub fn initialized() -> String {
    json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }).to_string()
}

/// Which tools do you have? (from `cursor`, for the next page).
pub fn list_tools(id: u64, cursor: Option<&str>) -> String {
    let mut message = json!({ "jsonrpc": "2.0", "id": id, "method": "tools/list" });
    if let Some(cursor) = cursor {
        message["params"] = json!({ "cursor": cursor });
    }
    message.to_string()
}

/// What a server answered to a request.
#[derive(Debug, Clone, PartialEq)]
pub enum Reply {
    Result(Value),
    Error(String),
}

/// The answer to request `id` in `line`, if that is what the line holds:
/// servers also write notes and logs.
pub fn reply_to(line: &str, id: u64) -> Option<Reply> {
    let message: Value = serde_json::from_str(line.trim()).ok()?;
    if message.get("id").and_then(Value::as_u64) != Some(id) {
        return None;
    }
    if let Some(error) = message.get("error") {
        let text = error
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or("error")
            .to_owned();
        return Some(Reply::Error(text));
    }
    Some(Reply::Result(
        message.get("result").cloned().unwrap_or(Value::Null),
    ))
}

/// The names of the tools of a `tools/list` result, and the cursor of the
/// next page.
pub fn tools_of(result: &Value) -> (Vec<String>, Option<String>) {
    let names = result
        .get("tools")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|tool| tool.get("name")?.as_str())
        .map(|name| name.chars().take(80).collect())
        .collect();
    let cursor = result
        .get("nextCursor")
        .and_then(Value::as_str)
        .filter(|cursor| !cursor.is_empty())
        .map(str::to_owned);
    (names, cursor)
}

/// The name and version a server gives in its answer to hello.
pub fn server_of(result: &Value) -> Option<String> {
    let info = result.get("serverInfo")?;
    let name = info.get("name")?.as_str()?;
    let text = match info.get("version").and_then(Value::as_str) {
        Some(version) => format!("{name} {version}"),
        None => name.to_owned(),
    };
    Some(text.chars().take(80).collect())
}

/// The messages of a stream of events (`data:` lines), as sent by HTTP
/// servers that answer with `text/event-stream`.
pub fn sse_messages(body: &str) -> Vec<String> {
    let mut messages = Vec::new();
    let mut current = String::new();
    for line in body.lines() {
        if let Some(data) = line.strip_prefix("data:") {
            if !current.is_empty() {
                current.push('\n');
            }
            current.push_str(data.trim_start());
        } else if line.trim().is_empty() && !current.is_empty() {
            messages.push(std::mem::take(&mut current));
        }
    }
    if !current.is_empty() {
        messages.push(current);
    }
    messages
}

/// `text` with its placeholders filled: `vars` first (`${CLAUDE_PLUGIN_ROOT}`,
/// `${extensionPath}`), then environment variables, written `${NAME}`,
/// `${NAME:-default}`, `{env:NAME}` (OpenCode) or `$NAME`. What cannot be
/// filled stays as written.
pub fn expand(
    text: &str,
    vars: &[(String, String)],
    env: &dyn Fn(&str) -> Option<String>,
) -> String {
    let lookup = |name: &str| {
        vars.iter()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.clone())
            .or_else(|| env(name))
    };
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find(['$', '{']) {
        out.push_str(&rest[..at]);
        let tail = &rest[at..];
        if let Some(inner) = tail.strip_prefix("${") {
            if let Some(end) = inner.find('}') {
                let body = &inner[..end];
                let (name, default) = match body.split_once(":-") {
                    Some((name, default)) => (name, Some(default)),
                    None => (body, None),
                };
                match lookup(name).or_else(|| default.map(str::to_owned)) {
                    Some(value) => out.push_str(&value),
                    None => out.push_str(&tail[..end + 3]),
                }
                rest = &inner[end + 1..];
                continue;
            }
        } else if let Some(inner) = tail.strip_prefix("{env:") {
            if let Some(end) = inner.find('}') {
                match lookup(&inner[..end]) {
                    Some(value) => out.push_str(&value),
                    None => out.push_str(&tail[..end + 6]),
                }
                rest = &inner[end + 1..];
                continue;
            }
        } else if let Some(inner) = tail.strip_prefix('$') {
            let end = inner
                .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
                .unwrap_or(inner.len());
            let name = &inner[..end];
            if !name.is_empty() && !name.starts_with(|c: char| c.is_ascii_digit()) {
                match lookup(name) {
                    Some(value) => out.push_str(&value),
                    None => out.push_str(&tail[..end + 1]),
                }
                rest = &inner[end..];
                continue;
            }
        }
        out.push_str(&tail[..1]);
        rest = &tail[1..];
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hello_and_the_question_for_tools_are_json_rpc() {
        let hello: Value = serde_json::from_str(&initialize(1)).unwrap();
        assert_eq!(hello["method"], "initialize");
        assert_eq!(hello["params"]["protocolVersion"], PROTOCOL_VERSION);
        assert_eq!(hello["params"]["clientInfo"]["name"], "Terminal_Duck");
        let tools: Value = serde_json::from_str(&list_tools(2, Some("p2"))).unwrap();
        assert_eq!(tools["params"]["cursor"], "p2");
        let note: Value = serde_json::from_str(&initialized()).unwrap();
        assert!(note.get("id").is_none());
    }

    #[test]
    fn answers_are_told_from_logs_and_other_requests() {
        assert_eq!(reply_to("starting server…", 1), None);
        assert_eq!(
            reply_to(r#"{"jsonrpc":"2.0","method":"notifications/message"}"#, 1),
            None
        );
        assert_eq!(reply_to(r#"{"jsonrpc":"2.0","id":2,"result":{}}"#, 1), None);
        assert_eq!(
            reply_to(
                r#"{"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"no"}}"#,
                1
            ),
            Some(Reply::Error("no".to_owned()))
        );
        let Some(Reply::Result(result)) = reply_to(
            r#"{"jsonrpc":"2.0","id":1,"result":{"serverInfo":{"name":"github","version":"1.2"}}}"#,
            1,
        ) else {
            panic!("no result");
        };
        assert_eq!(server_of(&result).as_deref(), Some("github 1.2"));
    }

    #[test]
    fn tools_come_page_by_page() {
        let (names, cursor) = tools_of(
            &json!({ "tools": [{ "name": "search" }, { "name": "open" }], "nextCursor": "c2" }),
        );
        assert_eq!(names, vec!["search", "open"]);
        assert_eq!(cursor.as_deref(), Some("c2"));
        assert_eq!(tools_of(&json!({ "tools": [], "nextCursor": "" })).1, None);
    }

    #[test]
    fn event_streams_carry_messages_in_data_lines() {
        let body = "event: message\ndata: {\"id\":1}\n\nid: 2\ndata: {\"a\":\ndata: 1}\n";
        assert_eq!(sse_messages(body), vec!["{\"id\":1}", "{\"a\":\n1}"]);
    }

    #[test]
    fn placeholders_are_filled_and_unknown_ones_stay() {
        let vars = vec![("CLAUDE_PLUGIN_ROOT".to_owned(), "C:/p".to_owned())];
        let env = |name: &str| (name == "TOKEN").then(|| "t0k".to_owned());
        assert_eq!(
            expand("${CLAUDE_PLUGIN_ROOT}/s.js", &vars, &env),
            "C:/p/s.js"
        );
        assert_eq!(expand("Bearer ${TOKEN}", &vars, &env), "Bearer t0k");
        assert_eq!(expand("{env:TOKEN}-$TOKEN.", &vars, &env), "t0k-t0k.");
        assert_eq!(
            expand("${MISSING:-x} ${MISSING} $5 {a}", &vars, &env),
            "x ${MISSING} $5 {a}"
        );
    }

    #[test]
    fn what_a_server_writes_back_is_masked() {
        assert_eq!(
            mask_text("bad token ghp_abcdefghijklmnopqrstuvwx given\n"),
            "bad token ••• given\n"
        );
    }
}
