//! Skills (a folder with a `SKILL.md`), commands (a file the user calls
//! with a `/`) and hooks (commands an agent runs by itself when something
//! happens), as the agents keep them.

use serde_json::Value;

/// What the head of a `SKILL.md` (or of a command file) says: its name,
/// what it is for, the tools it lets the agent use without asking and
/// whether the user can call it.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SkillHead {
    pub name: Option<String>,
    pub description: Option<String>,
    pub allowed_tools: Vec<String>,
    /// `user-invocable: false`: only the agent uses it, the user cannot
    /// call it.
    pub user_invocable: Option<bool>,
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
    // The text that goes on in the lines below its key: `description: >`,
    // or a long description broken over indented lines.
    let mut goes_on: Option<&str> = None;
    for line in lines {
        if line.trim() == "---" {
            return Some(head);
        }
        // `allowed-tools:` followed by `- Bash` lines.
        if let (Some("allowed-tools"), Some(item)) = (list_of, line.trim().strip_prefix("- ")) {
            head.allowed_tools.push(unquote(item));
            continue;
        }
        if line.trim().is_empty() || line.starts_with(char::is_whitespace) {
            let field = match goes_on {
                Some("name") => &mut head.name,
                Some("description") => &mut head.description,
                _ => continue,
            };
            let more = unquote(line);
            if !more.is_empty() {
                *field = Some(match field.take() {
                    Some(text) => format!("{text} {more}"),
                    None => more,
                });
            }
            continue;
        }
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        let key = key.trim();
        let value = value.trim();
        list_of = None;
        goes_on = None;
        match key {
            "name" | "description" => {
                goes_on = Some(if key == "name" { "name" } else { "description" });
                // `>`, `|`, `>-`, `|+`…: the text starts on the next line.
                let block = value.starts_with(['>', '|'])
                    && value[1..]
                        .chars()
                        .all(|c| matches!(c, '+' | '-' | '0'..='9'));
                if !value.is_empty() && !block {
                    let text = Some(unquote(value));
                    if key == "name" {
                        head.name = text;
                    } else {
                        head.description = text;
                    }
                }
            }
            "user-invocable" | "user_invocable" => {
                head.user_invocable = match unquote(value).to_ascii_lowercase().as_str() {
                    "true" => Some(true),
                    "false" => Some(false),
                    _ => None,
                }
            }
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

/// `text` cut to `max` characters, with `…` when something was left out.
pub fn clip(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_owned();
    }
    let mut cut: String = text.chars().take(max.saturating_sub(1)).collect();
    cut.truncate(cut.trim_end().len());
    cut.push('…');
    cut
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

/// Whether `name` can be typed after a `/` or a `$` as it is: letters,
/// digits, `-`, `_`, `.` and `:`. Other names are shown, but not offered
/// as something to type.
fn typeable(name: &str) -> bool {
    !name.is_empty()
        && name.chars().count() <= 80
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '.' | ':'))
}

/// What the user types in `agent` to call the skill named `name` (the
/// `name` of its head, else its folder), brought by the plugin `via` when
/// there is one. `None` when only the agent uses it: its head says
/// `user-invocable: false`, or its agent picks its skills by itself.
///
/// Claude Code calls a skill with a `/`, and the skills of a plugin with
/// the plugin first (`/plugin:skill`). Codex calls a skill with a `$`.
pub fn skill_invocation(
    agent: &str,
    name: &str,
    via: Option<&str>,
    user_invocable: Option<bool>,
) -> Option<String> {
    if user_invocable == Some(false) {
        return None;
    }
    let (mark, name) = match (agent, via) {
        ("claude", Some(plugin)) => ('/', format!("{plugin}:{name}")),
        ("claude", None) => ('/', name.to_owned()),
        ("codex", _) => ('$', name.to_owned()),
        _ => return None,
    };
    typeable(&name).then(|| format!("{mark}{name}"))
}

/// What the user types in `agent` to run the command kept in the file at
/// `relative` inside its `commands` folder (`/` between folders), brought
/// by the plugin `via` when there is one.
///
/// Claude Code and Gemini CLI join the folders and the file name with `:`
/// (`git/commit.md` is `/git:commit`), and Claude Code puts the plugin
/// first. OpenCode names a command by its file, at the top of the folder.
pub fn command_invocation(agent: &str, relative: &str, via: Option<&str>) -> Option<String> {
    let relative = relative.replace('\\', "/");
    let stem = relative
        .rsplit_once('.')
        .map_or(relative.as_str(), |(stem, _)| stem);
    let path = stem.replace('/', ":");
    let name = match (agent, via) {
        ("claude", Some(plugin)) => format!("{plugin}:{path}"),
        ("claude" | "gemini", _) => path,
        ("opencode", None) if !stem.contains('/') => path,
        _ => return None,
    };
    typeable(&name).then(|| format!("/{name}"))
}

/// What a command file in Markdown says it does: the `description` of its
/// head, else its first line of text.
pub fn markdown_description(text: &str) -> Option<String> {
    if let Some(description) = skill_head(text).and_then(|head| head.description) {
        return Some(clip(&description, 240));
    }
    let mut lines = text.trim_start_matches('\u{feff}').lines().peekable();
    if lines.peek().map(|line| line.trim()) == Some("---") {
        lines.next();
        for line in lines.by_ref() {
            if line.trim() == "---" {
                break;
            }
        }
    }
    lines
        .map(|line| line.trim().trim_start_matches('#').trim())
        .find(|line| !line.is_empty())
        .map(|line| clip(line, 240))
}

/// What a command file of Gemini CLI (TOML) says it does.
pub fn toml_description(text: &str) -> Option<String> {
    let table: toml::Table = toml::from_str(text).ok()?;
    let text = table.get("description")?.as_str()?.trim();
    (!text.is_empty()).then(|| clip(text, 240))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_skill_is_called_as_its_agent_calls_it() {
        assert_eq!(
            skill_invocation("claude", "caveman", None, None).as_deref(),
            Some("/caveman")
        );
        assert_eq!(
            skill_invocation("claude", "review", Some("my-plugin"), Some(true)).as_deref(),
            Some("/my-plugin:review")
        );
        assert_eq!(
            skill_invocation("codex", "pdf", None, None).as_deref(),
            Some("$pdf")
        );
        // Only the agent uses it, or its agent picks its skills by itself.
        assert_eq!(skill_invocation("claude", "x", None, Some(false)), None);
        assert_eq!(skill_invocation("gemini", "x", None, None), None);
        // A name that cannot be typed as it is.
        assert_eq!(skill_invocation("claude", "mi skill", None, None), None);
        assert_eq!(skill_invocation("codex", "a;b", None, None), None);
    }

    #[test]
    fn a_command_is_called_by_its_file() {
        assert_eq!(
            command_invocation("claude", "deploy.md", None).as_deref(),
            Some("/deploy")
        );
        assert_eq!(
            command_invocation("claude", "frontend/component.md", None).as_deref(),
            Some("/frontend:component")
        );
        assert_eq!(
            command_invocation("claude", "review.md", Some("tools")).as_deref(),
            Some("/tools:review")
        );
        assert_eq!(
            command_invocation("gemini", "git\\commit.toml", None).as_deref(),
            Some("/git:commit")
        );
        assert_eq!(
            command_invocation("opencode", "review.md", None).as_deref(),
            Some("/review")
        );
        assert_eq!(command_invocation("opencode", "a/review.md", None), None);
        assert_eq!(command_invocation("codex", "x.md", None), None);
        assert_eq!(command_invocation("claude", "a b.md", None), None);
    }

    #[test]
    fn long_text_is_cut_with_an_ellipsis() {
        assert_eq!(clip("corto", 240), "corto");
        assert_eq!(clip("una frase larga", 9), "una fras…");
        assert_eq!(clip("una frase", 5), "una…");
        assert_eq!(clip("ñandú ñandú", 6), "ñandú…");
        assert_eq!(clip(&"a".repeat(240), 240).chars().count(), 240);
        assert_eq!(clip(&"a".repeat(241), 240).chars().count(), 240);
    }

    #[test]
    fn a_command_file_says_what_it_does() {
        assert_eq!(
            markdown_description("---\ndescription: Revisa el código\n---\nHaz esto").as_deref(),
            Some("Revisa el código")
        );
        assert_eq!(
            markdown_description("---\nallowed-tools: Read\n---\n\n# Revisa el PR\n").as_deref(),
            Some("Revisa el PR")
        );
        assert_eq!(
            markdown_description("Crea un commit con $ARGUMENTS").as_deref(),
            Some("Crea un commit con $ARGUMENTS")
        );
        assert_eq!(markdown_description("\n  \n"), None);
        assert_eq!(
            toml_description("description = \"Hace un commit\"\nprompt = \"...\"\n").as_deref(),
            Some("Hace un commit")
        );
        assert_eq!(toml_description("prompt = \"...\""), None);
        assert_eq!(toml_description("no es = = toml"), None);

        // A description over several lines, as YAML writes it.
        let folded = skill_head(
            "---\nname: caveman\ndescription: >\n  Terse voice:\n  answer first.\n\n  Keep facts.\nallowed-tools: Read\n---\n",
        )
        .unwrap();
        assert_eq!(
            folded.description.as_deref(),
            Some("Terse voice: answer first. Keep facts.")
        );
        assert_eq!(folded.allowed_tools, vec!["Read"]);
        for mark in [">-", "|", "|+", ">2"] {
            let text = format!("---\ndescription: {mark}\n  Uno\n  dos\n---\n");
            assert_eq!(
                skill_head(&text).unwrap().description.as_deref(),
                Some("Uno dos"),
                "{mark}"
            );
        }
        let broken = skill_head("---\ndescription: \"Lee PDF\n  y los crea\"\nname: pdf\n---\n");
        assert_eq!(
            broken.as_ref().unwrap().description.as_deref(),
            Some("Lee PDF y los crea")
        );
        assert_eq!(broken.unwrap().name.as_deref(), Some("pdf"));
        assert_eq!(
            skill_head("---\ndescription: >\nname: x\n---\n")
                .unwrap()
                .description,
            None
        );

        let head = skill_head("---\nname: x\nuser-invocable: false\n---\n").unwrap();
        assert_eq!(head.user_invocable, Some(false));
        assert_eq!(
            skill_head("---\nname: x\n---\n").unwrap().user_invocable,
            None
        );
    }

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
