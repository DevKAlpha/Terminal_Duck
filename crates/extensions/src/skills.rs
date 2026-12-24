//! Skills (a folder with a `SKILL.md`) and hooks (commands an agent runs by
//! itself when something happens), as Claude Code and Codex keep them.

use serde_json::Value;

/// What the head of a `SKILL.md` says: its name, what it is for and the
/// tools it lets the agent use without asking.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SkillHead {
    pub name: Option<String>,
    pub description: Option<String>,
    pub allowed_tools: Vec<String>,
}

/// The head of a `SKILL.md`, between its two `---` lines. `None` when it
/// has none.
pub fn skill_head(text: &str) -> Option<SkillHead> {
    let text = text.trim_start_matches('\u{feff}');
    let mut lines = text.lines();
    if lines.next()?.trim() != "---" {
        return None;
    }
    let mut head = SkillHead::default();
    let mut list_of: Option<&str> = None;
    for line in lines {
        if line.trim() == "---" {
            return Some(head);
        }
        // `allowed-tools:` followed by `- Bash` lines.
        if let (Some("allowed-tools"), Some(item)) = (list_of, line.trim().strip_prefix("- ")) {
            head.allowed_tools.push(unquote(item));
            continue;
        }
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        if line.starts_with(char::is_whitespace) {
            continue;
        }
        let key = key.trim();
        let value = value.trim();
        list_of = None;
        match key {
            "name" if !value.is_empty() => head.name = Some(unquote(value)),
            "description" if !value.is_empty() => head.description = Some(unquote(value)),
            "allowed-tools" | "allowed_tools" => {
                if value.is_empty() {
                    list_of = Some("allowed-tools");
                } else {
                    let value = value.trim_start_matches('[').trim_end_matches(']');
                    head.allowed_tools.extend(
                        value
                            .split(',')
                            .map(unquote)
                            .filter(|tool| !tool.is_empty()),
                    );
                }
            }
            _ => {}
        }
    }
    None
}

fn unquote(text: &str) -> String {
    text.trim().trim_matches('"').trim_matches('\'').to_owned()
}

/// Whether the tools a skill may use without asking include running
/// commands.
pub fn allows_commands(tools: &[String]) -> bool {
    tools.iter().any(|tool| {
        let tool = tool.trim().to_ascii_lowercase();
        tool == "bash"
            || tool.starts_with("bash(")
            || tool == "powershell"
            || tool.starts_with("powershell(")
    })
}

/// Files that a skill may run: scripts, by their extension.
pub fn is_script(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    [
        ".sh", ".ps1", ".py", ".js", ".mjs", ".ts", ".bat", ".cmd", ".rb", ".exe",
    ]
    .iter()
    .any(|ext| name.ends_with(ext))
}

/// One command that an agent runs by itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hook {
    /// When: `PreToolUse`, `SessionStart`…
    pub event: String,
    /// For which tools, when the hook says (`Bash`, `Edit|Write`).
    pub matcher: Option<String>,
    pub command: String,
}

/// The hooks of a settings file of Claude Code (or of `hooks/hooks.json`
/// in a plugin): `{"hooks": {"<event>": [{"matcher": …, "hooks": [{"type":
/// "command", "command": …}]}]}}`.
pub fn hooks(root: &Value) -> Vec<Hook> {
    let Some(events) = root.get("hooks").and_then(Value::as_object) else {
        return Vec::new();
    };
    let mut found = Vec::new();
    for (event, groups) in events {
        for group in groups.as_array().into_iter().flatten() {
            let matcher = group
                .get("matcher")
                .and_then(Value::as_str)
                .filter(|matcher| !matcher.is_empty() && *matcher != "*")
                .map(str::to_owned);
            for hook in group
                .get("hooks")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                let Some(command) = hook.get("command").and_then(Value::as_str) else {
                    continue;
                };
                found.push(Hook {
                    event: event.clone(),
                    matcher: matcher.clone(),
                    command: command.to_owned(),
                });
            }
        }
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_head_of_a_skill_says_its_name_and_tools() {
        let head = skill_head(
            "---\nname: pdf\ndescription: \"Lee y crea PDF\"\nallowed-tools: Bash, Read\n---\n# PDF\n",
        )
        .unwrap();
        assert_eq!(head.name.as_deref(), Some("pdf"));
        assert_eq!(head.description.as_deref(), Some("Lee y crea PDF"));
        assert_eq!(head.allowed_tools, vec!["Bash", "Read"]);
        assert!(allows_commands(&head.allowed_tools));

        let listed = skill_head(
            "---\nname: x\nallowed-tools:\n  - Read\n  - \"Bash(git:*)\"\nother: 1\n---\n",
        )
        .unwrap();
        assert_eq!(listed.allowed_tools, vec!["Read", "Bash(git:*)"]);
        assert!(allows_commands(&listed.allowed_tools));

        assert_eq!(skill_head("# no head"), None);
        assert_eq!(skill_head("---\nname: never closed\n"), None);
        assert!(!allows_commands(&["Read".to_owned(), "Grep".to_owned()]));
    }

    #[test]
    fn scripts_are_told_by_their_extension() {
        assert!(is_script("scripts/fill.PY"));
        assert!(is_script("run.ps1"));
        assert!(!is_script("reference.md"));
    }

    #[test]
    fn hooks_are_read_event_by_event() {
        let found = hooks(&json!({
            "hooks": {
                "PreToolUse": [
                    { "matcher": "Bash", "hooks": [{ "type": "command", "command": "~/check.sh" }] },
                    { "matcher": "*", "hooks": [{ "type": "command", "command": "log" }, { "type": "prompt", "prompt": "x" }] }
                ],
                "SessionStart": [{ "hooks": [{ "type": "command", "command": "echo hi" }] }]
            }
        }));
        assert_eq!(
            found,
            vec![
                Hook {
                    event: "PreToolUse".into(),
                    matcher: Some("Bash".into()),
                    command: "~/check.sh".into()
                },
                Hook {
                    event: "PreToolUse".into(),
                    matcher: None,
                    command: "log".into()
                },
                Hook {
                    event: "SessionStart".into(),
                    matcher: None,
                    command: "echo hi".into()
                },
            ]
        );
        assert!(hooks(&json!({ "model": "x" })).is_empty());
    }
}
