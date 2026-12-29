//! The tools, the instructions and the guides, as DuckBord writes them
//! (`npm test` there makes `catalog.json`). A copy is inside this program, so
//! an agent has its tools at once, without opening DuckBord. When the DuckBord
//! that answers has another one, that one is used from then on.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::handshake::sha256;
use crate::server::clean;

const OWN: &str = include_str!("../catalog/catalog.json");
/// The form of the catalog this program understands.
const FORMAT: u64 = 1;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tool {
    pub name: String,
    pub title: String,
    pub description: String,
    pub input_schema: Value,
    pub annotations: Value,
    /// This program answers it, or takes steps around it (server.rs).
    pub server: bool,
}

impl Tool {
    pub fn takes(&self, argument: &str) -> bool {
        self.input_schema["properties"].get(argument).is_some()
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct Guide {
    pub title: String,
    pub text: String,
}

/// A task with a name: the person starts it from the menu of their agent, or
/// asks for it in their own words and the agent reads it as a guide.
#[derive(Debug, Clone, Deserialize)]
pub struct Prompt {
    pub name: String,
    pub title: String,
    pub description: String,
    pub text: String,
    /// What the person may write after the name.
    #[serde(default)]
    pub arguments: Vec<Argument>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Argument {
    pub name: String,
    pub description: String,
}

/// The longest argument that is passed on: what the person typed, not a file.
const ARGUMENT_MAX: usize = 2_000;

impl Prompt {
    /// Its text, with what the person wrote after the name.
    pub fn text_with(&self, given: &Value) -> String {
        let mut text = self.text.clone();
        for argument in &self.arguments {
            let value = match &given[&argument.name] {
                Value::String(value) => clean(value),
                Value::Number(value) => value.to_string(),
                _ => continue,
            };
            let value: String = value.trim().chars().take(ARGUMENT_MAX).collect();
            if !value.is_empty() {
                // Claude Code cuts at spaces what has no quotes, and shows the
                // agent the whole line.
                text.push_str(&format!(
                    "\n\nI gave this {}: {}. If my message shows more words after the command, all of them count.",
                    argument.name,
                    Value::from(value)
                ));
            }
        }
        text
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct Catalog {
    format: u64,
    pub instructions: String,
    /// More of them, for a project that keeps its board up to date.
    #[serde(default)]
    pub tracking: String,
    pub tools: Vec<Tool>,
    #[serde(default)]
    pub prompts: Vec<Prompt>,
    guides: serde_json::Map<String, Value>,
    #[serde(skip)]
    pub hash: String,
}

impl Catalog {
    pub fn own() -> Self {
        Self::read(OWN).expect("the catalog inside is checked by a test")
    }

    /// `None` when it is not a catalog, or one this program is too old for.
    pub fn read(text: &str) -> Option<Self> {
        // The hash is of the text with plain line ends, as DuckBord sends it.
        let text = text.replace("\r\n", "\n");
        let mut catalog: Self = serde_json::from_str(&text).ok()?;
        catalog.hash = sha256(text.as_bytes());
        (catalog.format == FORMAT).then_some(catalog)
    }

    pub fn tool(&self, name: &str) -> Option<&Tool> {
        self.tools.iter().find(|tool| tool.name == name)
    }

    fn guides(&self) -> impl Iterator<Item = (&str, Guide)> {
        self.guides.iter().filter_map(|(id, guide)| {
            Some((id.as_str(), serde_json::from_value(guide.clone()).ok()?))
        })
    }

    /// The guide called `topic` (its id or its title), or the steps of the
    /// command with that name; the list without one.
    pub fn guide(&self, topic: Option<&str>) -> String {
        let list = || {
            let guides = self
                .guides()
                .map(|(id, guide)| format!("- {id}: {}", guide.title));
            let commands = self
                .prompts
                .iter()
                .map(|prompt| format!("- {}: {}", prompt.name, prompt.title));
            guides
                .chain(["\nCommands:".to_owned()])
                .chain(commands)
                .collect::<Vec<_>>()
                .join("\n")
        };
        let Some(topic) = topic.map(str::trim).filter(|topic| !topic.is_empty()) else {
            return format!("Topics:\n{}", list());
        };
        // As a person may write it: "/duckbord:start-card", "Start card".
        let name = topic.rsplit([':', '/']).next().unwrap_or(topic);
        let name = name.rsplit("__").next().unwrap_or(name);
        let name = name.trim().replace([' ', '_'], "-");
        if let Some(prompt) = self
            .prompts
            .iter()
            .find(|prompt| prompt.name.eq_ignore_ascii_case(&name))
        {
            return format!("# {}\n\n{}", prompt.name, prompt.text);
        }
        let found = self
            .guides()
            .find(|(id, guide)| {
                id.eq_ignore_ascii_case(topic) || guide.title.to_lowercase() == topic.to_lowercase()
            })
            .map(|(_, guide)| format!("# {}\n\n{}", guide.title, guide.text));
        found.unwrap_or_else(|| {
            let own = self.guides().find(|(id, _)| *id == "own");
            format!(
                "There is no guide called that. For a board whose template is not here:\n\n{}\n\nTopics:\n{}",
                own.map(|(_, guide)| guide.text).unwrap_or_default(),
                list()
            )
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_catalog_inside_can_be_read() {
        let catalog = Catalog::own();
        assert!(catalog.tools.len() > 10);
        assert!(catalog.tool("board_read").unwrap().takes("place"));
        assert!(!catalog.tool("duckbord_guide").unwrap().takes("place"));
        assert_eq!(catalog.hash.len(), 64);
    }

    #[test]
    fn a_guide_by_id_by_title_or_the_closest_help() {
        let catalog = Catalog::own();
        assert!(catalog.guide(Some("Scrum")).starts_with("# Scrum"));
        assert!(catalog.guide(Some("it help desk")).starts_with("# IT"));
        assert!(catalog.guide(None).contains("- study:"));
        assert!(catalog.guide(Some("nope")).contains("- study:"));
    }

    #[test]
    fn a_command_is_found_as_people_write_it() {
        let catalog = Catalog::own();
        for name in [
            "start-card",
            "Start card",
            "/duckbord:start-card",
            "mcp__duckbord__start-card",
        ] {
            let text = catalog.guide(Some(name));
            assert!(text.starts_with("# start-card"), "{name}");
        }
        assert!(catalog.guide(None).contains("- finish-card:"));
    }

    #[test]
    fn a_command_gets_what_the_person_wrote_and_nothing_else() {
        let catalog = Catalog::own();
        let prompt = |name: &str| catalog.prompts.iter().find(|p| p.name == name).unwrap();
        let start = prompt("start-card");
        let with = |given: Value| start.text_with(&given)[start.text.len()..].to_owned();
        assert!(with(json!({ "card": "12" })).contains("this card: \"12\""));
        assert!(with(json!({ "card": 12 })).contains("\"12\""));
        assert!(with(json!({ "card": "a\"b\u{1b}[2J\u{e0041}" })).contains(r#""a\"b[2J""#));
        for nothing in [
            json!({}),
            json!(null),
            json!([1]),
            json!({ "card": " " }),
            json!({ "card": ["12"] }),
            json!({ "other": "12" }),
        ] {
            assert_eq!(with(nothing.clone()), "", "{nothing}");
        }
        assert!(with(json!({ "card": "ñ".repeat(9_000) })).chars().count() < ARGUMENT_MAX + 200);
        // One without arguments takes none.
        let next = prompt("next");
        assert_eq!(next.text_with(&json!({ "card": "12" })), next.text);
    }

    #[test]
    fn a_catalog_from_before_the_commands_is_read() {
        let mut old: Value = serde_json::from_str(OWN).unwrap();
        old.as_object_mut().unwrap().remove("tracking");
        for prompt in old["prompts"].as_array_mut().unwrap() {
            prompt.as_object_mut().unwrap().remove("arguments");
            prompt.as_object_mut().unwrap().remove("when");
        }
        let catalog = Catalog::read(&old.to_string()).unwrap();
        assert!(catalog.tracking.is_empty() && catalog.prompts[0].arguments.is_empty());
    }

    #[test]
    fn another_format_is_not_read() {
        assert!(Catalog::read(&OWN.replacen("\"format\": 1", "\"format\": 2", 1)).is_none());
        assert!(Catalog::read("{}").is_none());
    }
}
