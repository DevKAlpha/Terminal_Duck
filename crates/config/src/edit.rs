//! Small edits of the configuration file, made the way a person would make
//! them: one line changed, the comments and the rest of the file untouched.
//!
//! The window changes a setting through these (the default shell, a
//! shortcut); the file is then read again like after any edit by hand.

/// `value` written as a TOML string, quotes and escapes included.
pub fn toml_string(value: &str) -> String {
    toml::Value::String(value.to_string()).to_string()
}

/// The line ending the file uses.
fn ending(text: &str) -> &'static str {
    if text.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    }
}

/// Whether `line` sets `key` (`key = …`), or shows it commented out (`# key = …`).
fn sets(line: &str, key: &str, commented: bool) -> bool {
    let mut rest = line.trim_start();
    if commented {
        let Some(after) = rest.strip_prefix('#') else {
            return false;
        };
        rest = after.trim_start();
    }
    rest.strip_prefix(key)
        .is_some_and(|after| after.trim_start().starts_with('='))
}

fn is_table(line: &str) -> bool {
    line.trim_start().starts_with('[')
}

fn join(lines: &[String], ending: &str) -> String {
    let mut text = lines.join(ending);
    text.push_str(ending);
    text
}

/// `text` with the top-level setting `key` set to `value` (already written
/// as TOML), or removed when `value` is `None`. An existing line is replaced
/// in place; else a commented example of it (`# key = …`); else the line is
/// added after the last top-level setting, before the first table.
pub fn set_top_value(text: &str, key: &str, value: Option<&str>) -> String {
    let end = ending(text);
    let mut lines: Vec<String> = text.lines().map(str::to_string).collect();
    let top = lines
        .iter()
        .position(|l| is_table(l))
        .unwrap_or(lines.len());
    let existing = (0..top).find(|&i| sets(&lines[i], key, false));
    match (value, existing) {
        (Some(value), Some(i)) => lines[i] = format!("{key} = {value}"),
        (Some(value), None) => {
            let line = format!("{key} = {value}");
            if let Some(i) = (0..top).find(|&i| sets(&lines[i], key, true)) {
                lines[i] = line;
            } else {
                let after = (0..top).rev().find(|&i| {
                    let l = lines[i].trim_start();
                    !l.starts_with('#') && l.contains('=')
                });
                lines.insert(after.map_or(top, |i| i + 1), line);
            }
        }
        (None, Some(i)) => {
            lines.remove(i);
        }
        (None, None) => {}
    }
    join(&lines, end)
}

/// `text` with `key` of the table `[table]` set to `value` (already written
/// as TOML), or removed when `value` is `None`. An existing line is replaced;
/// else a commented example in the table; else the line goes after the last
/// line of the table. A missing table is added at the end of the file.
pub fn set_table_value(text: &str, table: &str, key: &str, value: Option<&str>) -> String {
    let end = ending(text);
    let mut lines: Vec<String> = text.lines().map(str::to_string).collect();
    let header = format!("[{table}]");
    let Some(start) = lines.iter().position(|l| l.trim() == header) else {
        let Some(value) = value else {
            return text.to_string();
        };
        let mut out = text.trim_end().to_string();
        if !out.is_empty() {
            out.push_str(end);
            out.push_str(end);
        }
        out.push_str(&format!("{header}{end}{key} = {value}{end}"));
        return out;
    };
    let stop = (start + 1..lines.len())
        .find(|&i| is_table(&lines[i]))
        .unwrap_or(lines.len());
    let existing = (start + 1..stop).find(|&i| sets(&lines[i], key, false));
    match (value, existing) {
        (Some(value), Some(i)) => lines[i] = format!("{key} = {value}"),
        (Some(value), None) => {
            let line = format!("{key} = {value}");
            if let Some(i) = (start + 1..stop).find(|&i| sets(&lines[i], key, true)) {
                lines[i] = line;
            } else {
                let last = (start + 1..stop)
                    .rev()
                    .find(|&i| !lines[i].trim().is_empty())
                    .unwrap_or(start);
                lines.insert(last + 1, line);
            }
        }
        (None, Some(i)) => {
            lines.remove(i);
        }
        (None, None) => {}
    }
    join(&lines, end)
}

#[cfg(test)]
mod tests {
    use super::*;

    const FILE: &str = "# Configuración\nversion = 1\n\n# Shell de las pestañas nuevas.\n# default_shell = \"pwsh\"\n\nscrollback = 5000\n\n[font]\nsize = 16\n\n[shortcuts]\n# Ejemplo:\n# paste = \"Ctrl+Shift+V\"\n\n[updates]\ncheck = true\n";

    #[test]
    fn a_commented_example_becomes_the_setting() {
        let updated = set_top_value(FILE, "default_shell", Some(&toml_string("git-bash")));

        assert!(updated.contains("# Shell de las pestañas nuevas.\ndefault_shell = \"git-bash\"\n"));
        assert!(!updated.contains("# default_shell"));
        let config = crate::Config::parse(&updated).unwrap();
        assert_eq!(config.default_shell.as_deref(), Some("git-bash"));
    }

    #[test]
    fn an_existing_setting_is_replaced_in_place_and_can_be_removed() {
        let once = set_top_value(FILE, "default_shell", Some("\"cmd\""));
        let twice = set_top_value(&once, "default_shell", Some("\"pwsh\""));

        assert_eq!(twice.matches("default_shell").count(), 1);
        assert!(twice.contains("default_shell = \"pwsh\""));
        assert!(!set_top_value(&twice, "default_shell", None).contains("default_shell"));
    }

    #[test]
    fn a_new_setting_goes_after_the_last_one_before_the_tables() {
        let updated = set_top_value("version = 1\n\n[font]\nsize = 16\n", "padding", Some("4"));

        assert_eq!(updated, "version = 1\npadding = 4\n\n[font]\nsize = 16\n");
    }

    #[test]
    fn a_table_value_replaces_its_example_then_itself() {
        let set = set_table_value(FILE, "shortcuts", "paste", Some("\"Ctrl+Alt+V\""));
        assert!(set.contains("[shortcuts]\n# Ejemplo:\npaste = \"Ctrl+Alt+V\"\n"));

        let again = set_table_value(&set, "shortcuts", "paste", Some("\"Alt+V\""));
        assert!(again.contains("paste = \"Alt+V\"") && !again.contains("Ctrl+Alt+V"));

        let added = set_table_value(&again, "shortcuts", "new-tab", Some("\"Ctrl+Alt+T\""));
        assert!(added.contains("paste = \"Alt+V\"\nnew-tab = \"Ctrl+Alt+T\"\n\n[updates]"));

        let config = crate::Config::parse(&added).unwrap();
        assert_eq!(
            config.shortcuts.get("new-tab").map(String::as_str),
            Some("Ctrl+Alt+T")
        );
        assert_eq!(config.font.size, 16);
    }

    #[test]
    fn a_removed_table_value_leaves_the_rest() {
        let set = set_table_value(FILE, "shortcuts", "paste", Some("\"Alt+V\""));

        let reset = set_table_value(&set, "shortcuts", "paste", None);

        assert!(!reset.contains("paste = "));
        assert!(reset.contains("[shortcuts]\n# Ejemplo:\n\n[updates]"));
    }

    #[test]
    fn a_missing_table_is_added_at_the_end_with_the_files_line_ends() {
        let updated = set_table_value("version = 1\r\n", "shortcuts", "paste", Some("\"Alt+V\""));

        assert_eq!(
            updated,
            "version = 1\r\n\r\n[shortcuts]\r\npaste = \"Alt+V\"\r\n"
        );
        assert_eq!(
            set_table_value("version = 1\n", "shortcuts", "paste", None),
            "version = 1\n"
        );
    }

    #[test]
    fn strings_are_written_as_toml_and_read_back_the_same() {
        assert_eq!(toml_string("pwsh"), "\"pwsh\"");
        for value in ["a\"b", "C:\\x", "Ctrl+Alt+V"] {
            let parsed: toml::Table =
                toml::from_str(&format!("x = {}", toml_string(value))).unwrap();
            assert_eq!(parsed["x"].as_str(), Some(value));
        }
    }
}
