//! JSON with comments and trailing commas, as OpenCode and others accept
//! it (`opencode.jsonc`), read as plain JSON.

use serde_json::Value;

/// `text` read as JSON, comments and trailing commas allowed. `None` when it
/// is not JSON even so.
pub fn parse(text: &str) -> Option<Value> {
    serde_json::from_str(text)
        .ok()
        .or_else(|| serde_json::from_str(&plain(text)).ok())
}

/// `text` without comments (`//…`, `/*…*/`) and without the comma before a
/// closing `}` or `]`. Strings are kept as they are.
fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    let mut in_string = false;
    while let Some(c) = chars.next() {
        if in_string {
            out.push(c);
            match c {
                '\\' => {
                    if let Some(next) = chars.next() {
                        out.push(next);
                    }
                }
                '"' => in_string = false,
                _ => {}
            }
            continue;
        }
        match c {
            '"' => {
                in_string = true;
                out.push(c);
            }
            '/' if chars.peek() == Some(&'/') => {
                for next in chars.by_ref() {
                    if next == '\n' {
                        out.push('\n');
                        break;
                    }
                }
            }
            '/' if chars.peek() == Some(&'*') => {
                chars.next();
                let mut last = '\0';
                for next in chars.by_ref() {
                    if last == '*' && next == '/' {
                        break;
                    }
                    last = next;
                }
                out.push(' ');
            }
            _ => out.push(c),
        }
    }
    without_trailing_commas(&out)
}

/// `text` without a comma that only white space separates from a closing
/// `}` or `]`, outside strings.
fn without_trailing_commas(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut in_string = false;
    let mut index = 0;
    while index < chars.len() {
        let c = chars[index];
        if in_string {
            out.push(c);
            if c == '\\' {
                if let Some(next) = chars.get(index + 1) {
                    out.push(*next);
                    index += 1;
                }
            } else if c == '"' {
                in_string = false;
            }
        } else if c == '"' {
            in_string = true;
            out.push(c);
        } else if c == ',' {
            let next = chars[index + 1..].iter().find(|c| !c.is_whitespace());
            if !matches!(next, Some('}') | Some(']')) {
                out.push(c);
            }
        } else {
            out.push(c);
        }
        index += 1;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn comments_and_trailing_commas_are_allowed() {
        let text = r#"{
  // the servers
  "mcp": { "servers": { "a": { "type": "local", "command": ["x"], }, }, },
  /* a block */ "url": "http://x//y", "s": "a /* b */ \" c",
}"#;
        assert_eq!(
            parse(text),
            Some(json!({
                "mcp": { "servers": { "a": { "type": "local", "command": ["x"] } } },
                "url": "http://x//y",
                "s": "a /* b */ \" c",
            }))
        );
    }

    #[test]
    fn what_is_not_json_is_nothing() {
        assert_eq!(parse("{ not json"), None);
        assert_eq!(parse("[1, 2,]"), Some(json!([1, 2])));
    }
}
