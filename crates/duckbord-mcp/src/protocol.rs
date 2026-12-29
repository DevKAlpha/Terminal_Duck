//! MCP over standard input and output: one JSON-RPC message per line.
//!
//! Two eras of the protocol are spoken at once. Since 2026-07-28 there is no
//! greeting: every request says its version and who asks. Before, an agent
//! starts with `initialize`. Most agents still do.

use std::io::{BufRead, Read, Write};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Map, Value};

use crate::server::{Reply, Server};

const MODERN: &str = "2026-07-28";
/// The versions with a greeting, newest first.
const LEGACY: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

/// The longest message of an agent.
const MESSAGE_MAX: u64 = 16 * 1024 * 1024;
/// Tools running at once: an agent that loses control does not take DuckBord
/// with it.
const RUNNING_MAX: usize = 16;
/// How long the tools that are running may take after the agent leaves.
const GOODBYE: Duration = Duration::from_secs(5);

const VERSION: &str = env!("CARGO_PKG_VERSION");

struct Session {
    server: Server,
    out: Mutex<Box<dyn Write + Send>>,
    /// The agent's name for itself, from `initialize`.
    agent: Mutex<String>,
    running: AtomicUsize,
}

fn info() -> Value {
    json!({ "name": "duckbord", "title": "DuckBord", "version": VERSION })
}

/// The name people know an agent by, from the one it gives.
pub fn agent_name(given: &str) -> String {
    let known = [
        ("claude", "Claude"),
        ("codex", "Codex"),
        ("gemini", "Gemini"),
        ("opencode", "OpenCode"),
        ("copilot", "Copilot"),
        ("cursor", "Cursor"),
    ];
    let lower = given.to_lowercase();
    match known.iter().find(|(part, _)| lower.contains(part)) {
        Some((_, name)) => (*name).into(),
        None => {
            let plain: String = given.chars().filter(|c| !c.is_control()).take(30).collect();
            if plain.trim().is_empty() {
                "AI".into()
            } else {
                plain
            }
        }
    }
}

/// Attends one agent until it closes its side.
pub fn serve(mut input: impl BufRead, output: impl Write + Send + 'static, server: Server) {
    let session = Arc::new(Session {
        server,
        out: Mutex::new(Box::new(output)),
        agent: Mutex::new("AI".into()),
        running: AtomicUsize::new(0),
    });
    loop {
        let mut line = Vec::new();
        match input
            .by_ref()
            .take(MESSAGE_MAX)
            .read_until(b'\n', &mut line)
        {
            Ok(0) | Err(_) => break,
            Ok(_) if line.trim_ascii().is_empty() => continue,
            Ok(_) => {}
        }
        match serde_json::from_slice::<Value>(&line) {
            Ok(message) => session.clone().receive(message),
            // Too long, or not JSON: there is no telling where the next starts.
            Err(_) if line.last() != Some(&b'\n') => {
                session.fail(&Value::Null, -32700, "Parse error", None);
                break;
            }
            Err(_) => session.fail(&Value::Null, -32700, "Parse error", None),
        }
    }
    let until = Instant::now() + GOODBYE;
    while session.running.load(Ordering::Relaxed) > 0 && Instant::now() < until {
        thread::sleep(Duration::from_millis(20));
    }
}

impl Session {
    fn send(&self, message: &Value) {
        let mut line = message.to_string();
        line.push('\n');
        let mut out = self.out.lock().unwrap_or_else(|error| error.into_inner());
        // An agent that left does not read: the loop ends by itself.
        let _ = out.write_all(line.as_bytes()).and_then(|()| out.flush());
    }

    fn fail(&self, id: &Value, code: i64, text: &str, data: Option<Value>) {
        let mut error = json!({ "code": code, "message": text });
        if let Some(data) = data {
            error["data"] = data;
        }
        self.send(&json!({ "jsonrpc": "2.0", "id": id, "error": error }));
    }

    fn receive(self: Arc<Self>, message: Value) {
        let id = &message["id"];
        let Some(method) = message["method"].as_str() else {
            // An answer to something this side never asks, or nonsense.
            if message.get("result").is_none() && message.get("error").is_none() {
                self.fail(&Value::Null, -32600, "Invalid request", None);
            }
            return;
        };
        if id.is_null() {
            return; // a notification: none asks for anything here
        }
        if !id.is_string() && !id.is_number() {
            return self.fail(&Value::Null, -32600, "Invalid request", None);
        }
        let params = &message["params"];
        let asked = params["_meta"]["io.modelcontextprotocol/protocolVersion"].as_str();
        let modern = asked.is_some();
        if asked.is_some_and(|version| version != MODERN && !LEGACY.contains(&version)) {
            let data = json!({ "supported": versions(), "requested": asked });
            return self.fail(id, -32022, "Unsupported protocol version", Some(data));
        }
        let mut result = match method {
            "initialize" => self.initialize(params),
            "ping" => json!({}),
            "server/discover" => self.discover(),
            "tools/list" => self.tools(modern),
            "tools/call" => return self.call(id.clone(), params, modern),
            "prompts/list" => self.prompts(modern),
            "prompts/get" => match self.prompt(params) {
                Some(prompt) => prompt,
                None => return self.fail(id, -32602, "Unknown prompt", None),
            },
            _ => return self.fail(id, -32601, &format!("Method not found: {method}"), None),
        };
        if modern {
            result["resultType"] = json!("complete");
        }
        self.send(&json!({ "jsonrpc": "2.0", "id": id, "result": result }));
    }

    fn initialize(&self, params: &Value) -> Value {
        let given = params["clientInfo"]["name"].as_str().unwrap_or_default();
        *self.agent.lock().unwrap_or_else(|error| error.into_inner()) = agent_name(given);
        let asked = params["protocolVersion"].as_str().unwrap_or_default();
        let version = LEGACY
            .iter()
            .find(|version| **version == asked)
            .unwrap_or(&LEGACY[0]);
        json!({
            "protocolVersion": version,
            "capabilities": { "tools": { "listChanged": true }, "prompts": { "listChanged": true } },
            "serverInfo": info(),
            "instructions": self.server.instructions(),
        })
    }

    fn discover(&self) -> Value {
        json!({
            "supportedVersions": versions(),
            "capabilities": { "tools": {}, "prompts": {} },
            "instructions": self.server.instructions(),
            "ttlMs": 3_600_000,
            "cacheScope": "private",
            "_meta": { "io.modelcontextprotocol/serverInfo": info() },
        })
    }

    fn tools(&self, modern: bool) -> Value {
        let tools: Vec<Value> = self
            .server
            .catalog()
            .tools
            .iter()
            .map(|tool| {
                json!({
                    "name": tool.name,
                    "title": tool.title,
                    "description": tool.description,
                    "inputSchema": tool.input_schema,
                    "annotations": tool.annotations,
                })
            })
            .collect();
        let mut result = json!({ "tools": tools });
        if modern {
            result["ttlMs"] = json!(600_000);
            result["cacheScope"] = json!("private");
        }
        result
    }

    fn prompts(&self, modern: bool) -> Value {
        let prompts: Vec<Value> = self
            .server
            .catalog()
            .prompts
            .iter()
            .map(|prompt| {
                json!({
                    "name": prompt.name,
                    "title": prompt.title,
                    "description": prompt.description,
                    "arguments": prompt.arguments,
                })
            })
            .collect();
        let mut result = json!({ "prompts": prompts });
        if modern {
            result["ttlMs"] = json!(600_000);
            result["cacheScope"] = json!("private");
        }
        result
    }

    fn prompt(&self, params: &Value) -> Option<Value> {
        let name = params["name"].as_str()?;
        let catalog = self.server.catalog();
        let prompt = catalog.prompts.iter().find(|prompt| prompt.name == name)?;
        Some(json!({
            "description": prompt.description,
            "messages": [
                { "role": "user", "content": { "type": "text", "text": prompt.text_with(&params["arguments"]) } },
            ],
        }))
    }

    /// Each tool runs on its own thread: one that waits for the person does
    /// not stop the others.
    fn call(self: Arc<Self>, id: Value, params: &Value, modern: bool) {
        let name = params["name"].as_str().unwrap_or_default().to_owned();
        let args = match &params["arguments"] {
            Value::Null => Map::new(),
            Value::Object(args) => args.clone(),
            _ => return self.fail(&id, -32602, "\"arguments\" is an object", None),
        };
        let given = &params["_meta"]["io.modelcontextprotocol/clientInfo"]["name"];
        let agent = given.as_str().map(agent_name).unwrap_or_else(|| {
            self.agent
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .clone()
        });
        if self.running.fetch_add(1, Ordering::Relaxed) >= RUNNING_MAX {
            self.running.fetch_sub(1, Ordering::Relaxed);
            let busy = "Too many tools at once. Wait for some to finish.";
            return self.answer(&id, &failed(busy), modern);
        }
        thread::spawn(move || {
            match self.server.run(&agent, &name, args) {
                Some((reply, changed)) => {
                    self.answer(&id, &reply, modern);
                    if changed && !modern {
                        for list in ["tools", "prompts"] {
                            self.send(&json!({
                                "jsonrpc": "2.0",
                                "method": format!("notifications/{list}/list_changed"),
                            }));
                        }
                    }
                }
                None => self.fail(&id, -32602, "Unknown tool", None),
            }
            self.running.fetch_sub(1, Ordering::Relaxed);
        });
    }

    fn answer(&self, id: &Value, reply: &Reply, modern: bool) {
        let mut result = json!({
            "content": [{ "type": "text", "text": reply.text }],
            "isError": reply.failed,
        });
        if modern {
            result["resultType"] = json!("complete");
        }
        self.send(&json!({ "jsonrpc": "2.0", "id": id, "result": result }));
    }
}

fn failed(text: &str) -> Reply {
    Reply {
        text: text.into(),
        failed: true,
    }
}

fn versions() -> Vec<&'static str> {
    [MODERN].into_iter().chain(LEGACY).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Clone, Default)]
    struct Out(Arc<Mutex<Vec<u8>>>);
    impl Write for Out {
        fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
            self.0.lock().unwrap().extend_from_slice(bytes);
            Ok(bytes.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    fn talk(lines: &[Value]) -> Vec<Value> {
        let input: String = lines.iter().map(|line| format!("{line}\n")).collect();
        talk_raw(input.as_bytes())
    }

    fn talk_raw(input: &[u8]) -> Vec<Value> {
        let out = Out::default();
        serve(input, out.clone(), Server::default());
        let bytes = out.0.lock().unwrap().clone();
        String::from_utf8(bytes)
            .unwrap()
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect()
    }

    #[test]
    fn an_agent_that_greets() {
        let answers = talk(&[
            json!({"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18","clientInfo":{"name":"claude-code"}}}),
            json!({"jsonrpc":"2.0","method":"notifications/initialized"}),
            json!({"jsonrpc":"2.0","id":"b","method":"tools/list"}),
        ]);
        assert_eq!(answers.len(), 2);
        assert_eq!(answers[0]["result"]["protocolVersion"], "2025-06-18");
        assert_eq!(answers[1]["id"], "b");
        let tools = answers[1]["result"]["tools"].as_array().unwrap();
        assert!(tools.iter().any(|tool| tool["name"] == "cards_edit"));
        // What is between this program and DuckBord is not the agent's.
        assert!(tools.iter().all(|tool| tool.get("server").is_none()));
        assert!(answers[1]["result"].get("resultType").is_none());
    }

    #[test]
    fn an_agent_of_the_new_protocol() {
        let meta = |version: &str| json!({ "io.modelcontextprotocol/protocolVersion": version });
        let answers = talk(&[
            json!({"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":meta(MODERN)}}),
            json!({"jsonrpc":"2.0","id":2,"method":"tools/list","params":{"_meta":meta(MODERN)}}),
            json!({"jsonrpc":"2.0","id":3,"method":"tools/list","params":{"_meta":meta("2030-01-01")}}),
        ]);
        assert_eq!(answers[0]["result"]["supportedVersions"][0], MODERN);
        assert_eq!(answers[0]["result"]["resultType"], "complete");
        assert_eq!(answers[1]["result"]["cacheScope"], "private");
        assert_eq!(answers[2]["error"]["code"], -32022);
        assert_eq!(answers[2]["error"]["data"]["requested"], "2030-01-01");
    }

    #[test]
    fn the_tasks_the_person_can_start() {
        let answers = talk(&[
            json!({"jsonrpc":"2.0","id":1,"method":"prompts/list"}),
            json!({"jsonrpc":"2.0","id":2,"method":"prompts/get","params":{"name":"start-card","arguments":{"card":"12"}}}),
            json!({"jsonrpc":"2.0","id":3,"method":"prompts/get","params":{"name":"nope"}}),
        ]);
        let prompts = answers[0]["result"]["prompts"].as_array().unwrap();
        assert!(prompts.iter().all(|prompt| prompt.get("text").is_none()));
        let start = prompts.iter().find(|p| p["name"] == "start-card").unwrap();
        assert_eq!(start["arguments"][0]["name"], "card");
        // None is required: some agents would refuse to start without it.
        assert!(start["arguments"][0].get("required").is_none());
        let message = &answers[1]["result"]["messages"][0];
        assert_eq!(message["role"], "user");
        assert!(message["content"]["text"]
            .as_str()
            .unwrap()
            .contains("\"12\""));
        assert_eq!(answers[2]["error"]["code"], -32602);
    }

    #[test]
    fn a_tool_that_needs_no_duckbord() {
        let call = |id: u64, name: &str, args: Value| json!({"jsonrpc":"2.0","id":id,"method":"tools/call","params":{"name":name,"arguments":args}});
        let answers = talk(&[
            call(1, "duckbord_guide", json!({ "topic": "scrum" })),
            call(2, "prepare", json!({})),
            call(3, "duckbord_guide", json!([])),
        ]);
        let of = |id: u64| answers.iter().find(|answer| answer["id"] == id).unwrap();
        let text = of(1)["result"]["content"][0]["text"].as_str().unwrap();
        assert!(text.starts_with("# Scrum"));
        assert_eq!(of(2)["error"]["code"], -32602);
        assert_eq!(of(3)["error"]["code"], -32602);
    }

    #[test]
    fn nonsense_gets_an_error_and_the_conversation_goes_on() {
        let answers = talk_raw(
            b"not json\n\n[]\n{\"id\":{},\"method\":\"ping\"}\n{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"nope\"}\n{\"id\":2,\"method\":\"ping\"}\n",
        );
        let codes: Vec<_> = answers
            .iter()
            .map(|a| a["error"]["code"].as_i64())
            .collect();
        assert_eq!(
            codes,
            [Some(-32700), Some(-32600), Some(-32600), Some(-32601), None]
        );
    }

    #[test]
    fn agents_have_the_name_people_know() {
        assert_eq!(agent_name("claude-code"), "Claude");
        assert_eq!(agent_name("codex-mcp-client"), "Codex");
        assert_eq!(agent_name("\u{1b}Mine\n"), "Mine");
        assert_eq!(agent_name(""), "AI");
    }
}
