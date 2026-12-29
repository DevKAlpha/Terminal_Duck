//! The files of the autopilot.
//!
//! The autopilot answers an AI agent that asks for permission, following
//! rules the user writes in a Markdown file: sections "Permitir",
//! "Rechazar" and "Preguntar", one rule per line (`- acción: patrón`), or
//! the same in English ("Allow", "Deny", "Ask", `- action: pattern`). The
//! rules are read and applied by the window (`ui/src/stores/autopilot.ts`);
//! this module keeps which file each project uses, writes the example file
//! and adds a rule the user approved.
//!
//! The window never names a file: it names a project, and the file is the
//! one the user chose for it in a dialog or the example made here.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use term_lang::Lang;

use crate::folders::config_dir;

/// The example rules, written when the user asks for one.
pub const AUTOPILOT_TEMPLATE: &str = include_str!("autopilot-template.md");
/// The same, in English.
pub const AUTOPILOT_TEMPLATE_EN: &str = include_str!("autopilot-template.en.md");

/// The rules started while the user plans with an agent: empty sections,
/// filled with the answers and, when the plan is approved, what it names.
pub const AUTOPILOT_PLAN_TEMPLATE: &str = include_str!("autopilot-plan.md");
/// The same, in English.
pub const AUTOPILOT_PLAN_TEMPLATE_EN: &str = include_str!("autopilot-plan.en.md");

/// The example rules in `lang`.
pub fn autopilot_template(lang: Lang) -> &'static str {
    match lang {
        Lang::Es => AUTOPILOT_TEMPLATE,
        Lang::En => AUTOPILOT_TEMPLATE_EN,
    }
}

/// The rules started while planning, in `lang`.
pub fn autopilot_plan_template(lang: Lang) -> &'static str {
    match lang {
        Lang::Es => AUTOPILOT_PLAN_TEMPLATE,
        Lang::En => AUTOPILOT_PLAN_TEMPLATE_EN,
    }
}

/// A rules file bigger than this is not a list of rules.
pub const AUTOPILOT_FILE_MAX: u64 = 256 * 1024;

/// The actions a rule can name, in Spanish and in English.
const ACTIONS: [(&str, &str); 7] = [
    ("editar", "edit"),
    ("crear", "create"),
    ("borrar", "delete"),
    ("leer", "read"),
    ("comando", "command"),
    ("web", "web"),
    ("duckbord", "duckbord"),
];

/// The action `word` names, by its Spanish and its English word.
fn action(word: &str) -> Option<(&'static str, &'static str)> {
    let word = plain(word);
    ACTIONS
        .into_iter()
        .find(|(es, en)| word == *es || word == *en)
}

/// A section of the rules file.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RuleSection {
    Allow,
    Deny,
    Ask,
}

impl RuleSection {
    /// The section named by the window: `allow`, `deny` or `ask`.
    pub fn parse(name: &str) -> Option<Self> {
        match name {
            "allow" => Some(Self::Allow),
            "deny" => Some(Self::Deny),
            "ask" => Some(Self::Ask),
            _ => None,
        }
    }

    /// Its heading in the file, without the `## `, in `lang`.
    pub fn heading(self, lang: Lang) -> &'static str {
        match (self, lang) {
            (Self::Allow, Lang::Es) => "Permitir",
            (Self::Deny, Lang::Es) => "Rechazar",
            (Self::Ask, Lang::Es) => "Preguntar",
            (Self::Allow, Lang::En) => "Allow",
            (Self::Deny, Lang::En) => "Deny",
            (Self::Ask, Lang::En) => "Ask",
        }
    }

    /// Whether `heading` names this section, in either language.
    fn named(self, heading: &str) -> bool {
        let heading = plain(heading);
        [Lang::Es, Lang::En]
            .into_iter()
            .any(|lang| plain(self.heading(lang)) == heading)
    }
}

/// The language a rules file is written in, by its section headings; with
/// none, the language of the app.
fn file_lang(text: &str) -> Lang {
    let headings: Vec<&str> = text
        .lines()
        .filter_map(|l| l.trim_start().strip_prefix("## "))
        .collect();
    for lang in [Lang::En, Lang::Es] {
        let sections = [RuleSection::Allow, RuleSection::Deny, RuleSection::Ask];
        if headings
            .iter()
            .any(|h| sections.iter().any(|s| plain(h) == plain(s.heading(lang))))
        {
            return lang;
        }
    }
    term_lang::current()
}

/// `text` lower-cased and without accents, for comparing headings.
fn plain(text: &str) -> String {
    text.trim()
        .to_lowercase()
        .replace(['á', 'à'], "a")
        .replace(['é', 'è'], "e")
        .replace(['í', 'ì'], "i")
        .replace(['ó', 'ò'], "o")
        .replace(['ú', 'ù', 'ü'], "u")
}

/// Whether `line` is a rule the window may write: one line, `acción: patrón`
/// or `action: pattern`, with a known action and a pattern of at most 300
/// characters.
pub fn valid_rule(line: &str) -> bool {
    if line.contains(['\n', '\r']) || line.chars().count() > 300 {
        return false;
    }
    let Some((word, pattern)) = line.split_once(':') else {
        return false;
    };
    action(word).is_some() && !pattern.trim().is_empty()
}

/// The rule `line` with its action in `lang`: `editar: a.css` is
/// `edit: a.css` in an English file.
fn rule_in(line: &str, lang: Lang) -> String {
    let line = line.trim();
    let Some((word, pattern)) = line.split_once(':') else {
        return line.to_string();
    };
    match action(word) {
        Some((es, en)) => {
            let word = if lang == Lang::En { en } else { es };
            format!("{word}: {}", pattern.trim())
        }
        None => line.to_string(),
    }
}

/// `text` with the rule `line` added at the end of `section`. A file
/// without that section gets it at its end. The rest of the file, comments
/// and line endings included, stays as it was. The rule and a new heading
/// are written in the language of the file.
pub fn add_rule(text: &str, section: RuleSection, line: &str) -> String {
    let ending = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let lang = file_lang(text);
    let rule = format!("- {}", rule_in(line, lang));
    let lines: Vec<&str> = text.lines().collect();
    let start = lines.iter().position(|l| {
        l.trim_start()
            .strip_prefix("## ")
            .is_some_and(|h| section.named(h))
    });
    let Some(start) = start else {
        let mut out = text.trim_end().to_string();
        if !out.is_empty() {
            out.push_str(ending);
            out.push_str(ending);
        }
        out.push_str(&format!(
            "## {}{ending}{ending}{rule}{ending}",
            section.heading(lang)
        ));
        return out;
    };
    // The section ends at the next heading; the rule goes after its last
    // non-empty line, so blank lines before the next heading stay.
    let end = lines[start + 1..]
        .iter()
        .position(|l| l.trim_start().starts_with('#'))
        .map_or(lines.len(), |offset| start + 1 + offset);
    let last = (start + 1..end)
        .rev()
        .find(|&i| !lines[i].trim().is_empty())
        .unwrap_or(start);
    let mut out: Vec<String> = lines.iter().map(|l| (*l).to_string()).collect();
    if last == start {
        // An empty section: a blank line after the heading, then the rule.
        out.insert(start + 1, String::new());
        out.insert(start + 2, rule);
    } else {
        out.insert(last + 1, rule);
    }
    let mut joined = out.join(ending);
    joined.push_str(ending);
    joined
}

/// Which rules file each project uses. The key is the project id, or
/// `general` for the terminals of no project.
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct AutopilotFiles {
    files: BTreeMap<String, String>,
}

impl AutopilotFiles {
    /// Reads the list. A missing or damaged file is an empty list.
    pub fn load(path: &Path) -> Self {
        fs::read_to_string(path)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        let text = serde_json::to_string_pretty(self).map_err(io::Error::other)?;
        fs::write(path, text)
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        self.files.get(key).map(String::as_str)
    }

    pub fn set(&mut self, key: &str, file: &Path) {
        self.files
            .insert(key.to_string(), file.to_string_lossy().into_owned());
    }
}

/// Whether `key` can name a project in the list and a file of its own.
pub fn valid_autopilot_key(key: &str) -> bool {
    !key.is_empty()
        && key.len() <= 64
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Where the list of rules files is kept.
pub fn autopilot_files_path() -> Option<PathBuf> {
    Some(config_dir()?.join("autopilot.json"))
}

/// Where the example rules file of `key` is written.
pub fn autopilot_example_path(key: &str) -> Option<PathBuf> {
    Some(config_dir()?.join("autopilot").join(format!("{key}.md")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_rule_goes_at_the_end_of_its_section() {
        let text =
            "# Reglas\n\n## Permitir\n\n- editar: a.css\n\n## Rechazar\n\n- comando: git push*\n";

        let updated = add_rule(text, RuleSection::Allow, "comando: npm test");

        assert_eq!(
            updated,
            "# Reglas\n\n## Permitir\n\n- editar: a.css\n- comando: npm test\n\n## Rechazar\n\n- comando: git push*\n"
        );
    }

    #[test]
    fn a_missing_section_is_added_at_the_end() {
        let updated = add_rule("# Reglas\n", RuleSection::Deny, "borrar: **");

        assert_eq!(updated, "# Reglas\n\n## Rechazar\n\n- borrar: **\n");
    }

    #[test]
    fn an_empty_section_gets_its_first_rule_and_windows_line_ends_stay() {
        let updated = add_rule("## Preguntar\r\n", RuleSection::Ask, "web: example.com");

        assert_eq!(updated, "## Preguntar\r\n\r\n- web: example.com\r\n");
    }

    #[test]
    fn headings_are_found_without_accents_or_case() {
        let updated = add_rule(
            "## PERMITIR\n- leer: docs/**\n",
            RuleSection::Allow,
            "leer: a",
        );

        assert!(updated.ends_with("- leer: docs/**\n- leer: a\n"));
    }

    #[test]
    fn only_one_line_with_a_known_action_is_a_rule() {
        assert!(valid_rule("editar: src/**/*.css"));
        assert!(valid_rule("Comando: npm test"));
        assert!(!valid_rule("ejecutar: npm test"));
        assert!(!valid_rule("editar:"));
        assert!(!valid_rule("editar: a\n## Permitir"));
    }

    #[test]
    fn the_plan_file_starts_empty_and_takes_rules() {
        let text = add_rule(
            AUTOPILOT_PLAN_TEMPLATE,
            RuleSection::Allow,
            "editar: src/a.ts",
        );
        let text = add_rule(&text, RuleSection::Deny, "comando: git push*");

        assert!(text.contains("## Permitir\n\n- editar: src/a.ts\n"));
        assert!(text.contains("## Rechazar\n\n- comando: git push*\n"));
        assert!(text.contains("## Preguntar"));
        // Only the two rules are in the sections.
        let sections = &text[text.find("## Permitir").unwrap()..];
        assert_eq!(sections.matches("\n- ").count(), 2, "{text}");
    }

    #[test]
    fn an_english_file_gets_its_rules_and_headings_in_english() {
        let text = "# Rules\n\n## Allow\n\n- edit: a.css\n";

        let updated = add_rule(text, RuleSection::Allow, "comando: npm test");
        assert_eq!(
            updated,
            "# Rules\n\n## Allow\n\n- edit: a.css\n- command: npm test\n"
        );

        let updated = add_rule(text, RuleSection::Deny, "borrar: **");
        assert!(updated.ends_with("## Allow\n\n- edit: a.css\n\n## Deny\n\n- delete: **\n"));
    }

    #[test]
    fn a_spanish_file_gets_its_rules_in_spanish_whatever_the_window_sends() {
        let updated = add_rule("## Permitir\n", RuleSection::Allow, "edit: a.css");

        assert_eq!(updated, "## Permitir\n\n- editar: a.css\n");
    }

    #[test]
    fn a_file_without_sections_follows_the_language_of_the_app() {
        let updated = term_lang::with(Lang::En, || {
            add_rule("# Mine\n", RuleSection::Ask, "web: a.com")
        });

        assert_eq!(updated, "# Mine\n\n## Ask\n\n- web: a.com\n");
    }

    #[test]
    fn english_actions_are_rules_too() {
        assert!(valid_rule("edit: src/**/*.css"));
        assert!(valid_rule("Command: npm test"));
        assert!(valid_rule("delete: tmp/**"));
        assert!(!valid_rule("run: npm test"));
    }

    #[test]
    fn the_english_files_read_as_rules_and_match_the_spanish_ones() {
        for (es, en) in [
            (AUTOPILOT_TEMPLATE, AUTOPILOT_TEMPLATE_EN),
            (AUTOPILOT_PLAN_TEMPLATE, AUTOPILOT_PLAN_TEMPLATE_EN),
        ] {
            for section in [RuleSection::Allow, RuleSection::Deny, RuleSection::Ask] {
                assert!(es.contains(&format!("## {}", section.heading(Lang::Es))));
                assert!(en.contains(&format!("## {}", section.heading(Lang::En))));
            }
            let rules = |text: &str, lang: Lang| -> Vec<String> {
                // The notes above the sections are not rules.
                text.lines()
                    .skip_while(|l| !l.starts_with("## "))
                    .filter_map(|l| l.strip_prefix("- "))
                    .filter(|l| valid_rule(l))
                    .map(|l| rule_in(l, lang))
                    .collect()
            };
            // The same rules, each in its language.
            assert_eq!(rules(es, Lang::En), rules(en, Lang::En));
            assert_eq!(file_lang(en), Lang::En);
            assert_eq!(file_lang(es), Lang::Es);
        }
    }

    #[test]
    fn the_example_file_reads_as_rules() {
        assert!(AUTOPILOT_TEMPLATE.contains("## Permitir"));
        assert!(AUTOPILOT_TEMPLATE.contains("## Rechazar"));
        assert!(AUTOPILOT_TEMPLATE.contains("## Preguntar"));
    }

    #[test]
    fn keys_name_files_safely() {
        assert!(valid_autopilot_key("general"));
        assert!(valid_autopilot_key("3e7b52bb-ff9d"));
        assert!(!valid_autopilot_key("../config"));
        assert!(!valid_autopilot_key(""));
    }

    #[test]
    fn the_list_of_files_survives_a_round_trip() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("autopilot.json");
        let mut files = AutopilotFiles::default();
        files.set("general", Path::new("C:/reglas.md"));
        files.save(&path).unwrap();

        assert_eq!(
            AutopilotFiles::load(&path).get("general"),
            Some("C:/reglas.md")
        );
        assert_eq!(
            AutopilotFiles::load(&folder.path().join("none.json")).get("general"),
            None
        );
    }
}
