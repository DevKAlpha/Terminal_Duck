//! What a text loses before it is written to the log or shared: control
//! characters, the name of the user in their folders, and anything that
//! looks like a key, a token or a password.

use std::path::Path;

use term_extensions::risk::{is_secret_name, looks_like_key, masked_url, MASK};

/// The longest text kept of one event, in characters.
pub const MAX_CHARS: usize = 2000;

/// Cleans texts for the log, knowing the home folder of the user.
#[derive(Debug, Clone, Default)]
pub struct Redactor {
    /// The ways the home folder can be written, longest first.
    homes: Vec<String>,
}

impl Redactor {
    /// A redactor that writes `home`, however it is spelled, as `~`.
    pub fn new(home: Option<&Path>) -> Self {
        let mut homes = Vec::new();
        if let Some(home) = home.and_then(Path::to_str) {
            let home = home.trim_end_matches(['\\', '/']);
            if home.len() > 3 {
                let slashed = home.replace('\\', "/");
                homes.push(home.to_owned());
                homes.push(slashed.clone());
                homes.push(home.replace('\\', "\\\\"));
                // The same folder as Git Bash and WSL write it.
                if let Some((drive, rest)) = slashed.split_once(":/") {
                    let drive = drive.to_ascii_lowercase();
                    homes.push(format!("/{drive}/{rest}"));
                    homes.push(format!("/mnt/{drive}/{rest}"));
                }
            }
        }
        homes.sort_by_key(|form| std::cmp::Reverse(form.len()));
        homes.dedup();
        Self { homes }
    }

    /// `text` on one line, as it can be written and shared.
    pub fn clean(&self, text: &str) -> String {
        let text = one_line(text);
        let text = self
            .homes
            .iter()
            .fold(text, |text, home| replace_folder(&text, home, "~"));
        let text = other_users(&text);
        clip(&secrets(&text), MAX_CHARS)
    }
}

/// `text` without control characters or colour codes; line breaks and tabs
/// become spaces.
fn one_line(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            // A colour or cursor sequence: ESC [ ... final letter.
            '\u{1b}' => {
                if chars.peek() == Some(&'[') {
                    chars.next();
                    for next in chars.by_ref() {
                        if ('\u{40}'..='\u{7e}').contains(&next) {
                            break;
                        }
                    }
                }
            }
            '\n' | '\r' | '\t' => out.push(' '),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    out
}

/// `text` with every `folder` (letters in any case) that ends where a name
/// ends written as `with`.
fn replace_folder(text: &str, folder: &str, with: &str) -> String {
    let needle = folder.as_bytes();
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut start = 0;
    let mut at = 0;
    while at + needle.len() <= bytes.len() {
        let end = at + needle.len();
        let matches = text.is_char_boundary(at)
            && bytes[at..end].eq_ignore_ascii_case(needle)
            && text[end..]
                .chars()
                .next()
                .is_none_or(|next| !next.is_alphanumeric() && !matches!(next, '_' | '-' | '.'));
        if matches {
            out.push_str(&text[start..at]);
            out.push_str(with);
            start = end;
            at = end;
        } else {
            at += 1;
        }
    }
    out.push_str(&text[start..]);
    out
}

/// `text` with the name of any other user folder (`C:\Users\name`,
/// `/home/name`) hidden.
fn other_users(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    loop {
        let lower = rest.to_ascii_lowercase();
        let found = ["\\users\\", "/users/", "/home/"]
            .iter()
            .filter_map(|marker| lower.find(marker).map(|at| at + marker.len()))
            .min();
        let Some(name_at) = found else {
            out.push_str(rest);
            return out;
        };
        let name_len = rest[name_at..]
            .find(['\\', '/', '"', '\'', ' ', ':', ';', ',', ')'])
            .unwrap_or(rest.len() - name_at);
        out.push_str(&rest[..name_at]);
        if name_len > 0 {
            out.push_str(MASK);
        }
        rest = &rest[name_at + name_len..];
    }
}

/// What can wrap a word without being part of it.
const WRAPPING: [char; 13] = [
    '"', '\'', '`', ',', ';', '(', ')', '[', ']', '{', '}', '<', '>',
];

/// `text` with keys, tokens and passwords hidden, word by word.
fn secrets(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut hide_next = false;
    for (index, word) in text.split(' ').enumerate() {
        if index > 0 {
            out.push(' ');
        }
        if word.is_empty() {
            continue;
        }
        // Quotes and brackets around the word stay as they are.
        let start = word.len() - word.trim_start_matches(WRAPPING).len();
        let (head, rest) = word.split_at(start);
        let core = rest.trim_end_matches(WRAPPING);
        let tail = &rest[core.len()..];
        let shown = if core.is_empty() {
            core.to_owned()
        } else if hide_next && !core.eq_ignore_ascii_case("bearer") {
            hide_next = false;
            MASK.to_owned()
        } else {
            hide_next = false;
            secret_word(core, &mut hide_next)
        };
        out.push_str(head);
        out.push_str(&shown);
        out.push_str(tail);
    }
    out
}

/// One word, hidden if it is a secret. Says in `hide_next` when the next
/// word is one (`password: hunter2`, `Bearer abc`).
fn secret_word(word: &str, hide_next: &mut bool) -> String {
    if word.contains("://") {
        return masked_url(word);
    }
    for separator in ['=', ':'] {
        if let Some((name, value)) = word.split_once(separator) {
            if !name.is_empty() && is_secret_name(name) {
                if value.is_empty() {
                    *hide_next = true;
                    return word.to_owned();
                }
                return format!("{name}{separator}{MASK}");
            }
            if looks_like_key(value) || looks_random(value) {
                return format!("{name}{separator}{MASK}");
            }
        }
    }
    if word.eq_ignore_ascii_case("bearer") || word.eq_ignore_ascii_case("basic") {
        *hide_next = true;
        return word.to_owned();
    }
    if looks_like_key(word) || looks_random(word) {
        return MASK.to_owned();
    }
    word.to_owned()
}

/// A long run of letters and digits mixed, as keys of unknown shapes are.
fn looks_random(word: &str) -> bool {
    word.len() >= 32
        && word
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '+' | '/' | '='))
        && word.chars().any(|c| c.is_ascii_digit())
        && word.chars().any(|c| c.is_ascii_alphabetic())
}

/// `text` cut to `max` characters, with `…` when it was longer.
pub fn clip(text: &str, max: usize) -> String {
    match text.char_indices().nth(max) {
        Some((at, _)) => format!("{}…", &text[..at]),
        None => text.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn redactor() -> Redactor {
        Redactor::new(Some(Path::new(r"C:\Users\Ana")))
    }

    #[test]
    fn the_home_folder_is_written_as_a_tilde_however_it_is_spelled() {
        let r = redactor();
        assert_eq!(r.clean(r"C:\Users\Ana\proyecto\a.txt"), r"~\proyecto\a.txt");
        assert_eq!(r.clean(r"c:\users\ana\x"), r"~\x");
        assert_eq!(r.clean("C:/Users/Ana/x"), "~/x");
        assert_eq!(
            r.clean(r#"{"path":"C:\\Users\\Ana\\x"}"#),
            r#"{"path":"~\\x"}"#
        );
        assert_eq!(
            r.clean("/c/Users/Ana/x and /mnt/c/Users/Ana/y"),
            "~/x and ~/y"
        );
    }

    #[test]
    fn another_name_that_starts_like_the_user_is_not_the_home_folder() {
        assert_eq!(
            redactor().clean(r"C:\Users\Anabel\x"),
            format!(r"C:\Users\{MASK}\x")
        );
    }

    #[test]
    fn the_folders_of_other_users_lose_their_name() {
        let r = Redactor::default();
        assert_eq!(r.clean(r"C:\Users\Pedro\x"), format!(r"C:\Users\{MASK}\x"));
        assert_eq!(
            r.clean("/home/pedro/.bashrc"),
            format!("/home/{MASK}/.bashrc")
        );
        assert_eq!(r.clean(r"C:\Users\"), r"C:\Users\");
    }

    #[test]
    fn keys_tokens_and_passwords_are_hidden() {
        let r = Redactor::default();
        let key = "ghp_abcdefghijklmnopqrstuvwxyz0123";
        assert_eq!(
            r.clean(&format!("using {key} now")),
            format!("using {MASK} now")
        );
        assert_eq!(
            r.clean("GITHUB_TOKEN=abc123"),
            format!("GITHUB_TOKEN={MASK}")
        );
        assert_eq!(
            r.clean("password: hunter2 ok"),
            format!("password: {MASK} ok")
        );
        assert_eq!(
            r.clean("Authorization: Bearer abc.def"),
            format!("Authorization: Bearer {MASK}")
        );
        assert_eq!(
            r.clean("https://ana:secreto@example.com/x"),
            format!("https://ana:{MASK}@example.com/x")
        );
        assert_eq!(
            r.clean("hash 3f7a9c2e8b1d4f6a0c5e7b9d2f4a6c8e0b1d3f5a"),
            format!("hash {MASK}")
        );
        assert_eq!(r.clean(&format!("\"{key}\",")), format!("\"{MASK}\","));
    }

    #[test]
    fn ordinary_words_and_errors_stay() {
        let r = Redactor::default();
        let line = "No se pudo abrir el archivo: Access is denied. (os error 5)";
        assert_eq!(r.clean(line), line);
        assert_eq!(r.clean("error=timeout code: 2"), "error=timeout code: 2");
    }

    #[test]
    fn control_characters_and_colours_go_and_lines_join() {
        let r = Redactor::default();
        assert_eq!(r.clean("a\nb\tc\u{7}d"), "a b cd");
        assert_eq!(r.clean("\u{1b}[31mrojo\u{1b}[0m"), "rojo");
    }

    #[test]
    fn a_long_text_is_cut() {
        let text = "ñ".repeat(MAX_CHARS + 50);
        let clean = Redactor::default().clean(&text);
        assert_eq!(clean.chars().count(), MAX_CHARS + 1);
        assert!(clean.ends_with('…'));
    }
}
