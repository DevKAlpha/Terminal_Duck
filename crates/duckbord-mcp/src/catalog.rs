//! The tools, the instructions and the guides, as DuckBord writes them
//! (`npm test` there makes `catalog.json`). A copy is inside this program, so
//! an agent has its tools at once, without opening DuckBord. When the DuckBord
//! that answers has another one, that one is used from then on.

use serde::Deserialize;
use serde_json::Value;

use crate::handshake::sha256;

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

/// A task the person starts from the menu of their agent.
#[derive(Debug, Clone, Deserialize)]
pub struct Prompt {
    pub name: String,
    pub title: String,
    pub description: String,
    pub text: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Catalog {
    format: u64,
    pub instructions: String,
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

    /// The guide called `topic` (its id or its title); the list without one.
    pub fn guide(&self, topic: Option<&str>) -> String {
        let list = || {
            self.guides()
                .map(|(id, guide)| format!("- {id}: {}", guide.title))
                .collect::<Vec<_>>()
                .join("\n")
        };
        let Some(topic) = topic.map(str::trim).filter(|topic| !topic.is_empty()) else {
            return format!("Topics:\n{}", list());
        };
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
    fn another_format_is_not_read() {
        assert!(Catalog::read(&OWN.replacen("\"format\": 1", "\"format\": 2", 1)).is_none());
        assert!(Catalog::read("{}").is_none());
    }
}
