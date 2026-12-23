//! Where Claude Code is working, read from the transcript it keeps of each
//! conversation.
//!
//! Claude Code writes every conversation to
//! `<its folder>/projects/<folder it started in, as a name>/<session id>.jsonl`,
//! one JSON object per line, and each step records the folder it ran in
//! (`cwd`). That folder follows the agent when it moves into a subfolder.
//! Nothing here starts Claude Code or writes to its files.

use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

/// How much of the end of a transcript is read to find the last folder.
/// The last steps are a few kilobytes; a long tool result can be more.
const TAIL: u64 = 256 * 1024;

/// Longest folder name Claude Code makes from a path. A longer path gets a
/// name this side cannot work out, and is not looked for.
const MAX_NAME: usize = 200;

/// The folder of Claude Code's own files: `CLAUDE_CONFIG_DIR` when the user
/// set it, else `.claude` in the home folder.
pub fn claude_dir(config_dir: Option<&str>, home: Option<&Path>) -> Option<PathBuf> {
    match config_dir.filter(|value| !value.trim().is_empty()) {
        Some(dir) => Some(PathBuf::from(dir)),
        None => Some(home?.join(".claude")),
    }
}

/// Whether `id` has the shape of a session id (a UUID): only then is it
/// used to name a file.
pub fn is_session_id(id: &str) -> bool {
    let bytes = id.as_bytes();
    bytes.len() == 36
        && bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
}

/// The name Claude Code gives the folder of the conversations started in
/// `folder`: every character that is not a letter or a digit becomes `-`
/// (`C:\work\my_app` is `C--work-my-app`). `None` for a path too long.
pub fn project_name(folder: &Path) -> Option<String> {
    let name: String = folder
        .to_string_lossy()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    (!name.is_empty() && name.len() <= MAX_NAME).then_some(name)
}

/// The transcript of the conversation `id`, wherever it started.
pub fn transcript(claude_dir: &Path, id: &str) -> Option<PathBuf> {
    if !is_session_id(id) {
        return None;
    }
    let file = format!("{id}.jsonl");
    fs::read_dir(claude_dir.join("projects"))
        .ok()?
        .flatten()
        .map(|entry| entry.path().join(&file))
        .find(|path| path.is_file())
}

/// The folder the last step of a transcript ran in.
pub fn last_folder(transcript: &Path) -> Option<PathBuf> {
    let mut file = File::open(transcript).ok()?;
    let length = file.metadata().ok()?.len();
    let start = length.saturating_sub(TAIL);
    file.seek(SeekFrom::Start(start)).ok()?;
    let mut tail = Vec::new();
    file.take(TAIL).read_to_end(&mut tail).ok()?;
    let text = String::from_utf8_lossy(&tail);
    // Read from the middle of the file, the first line is cut.
    let lines: Vec<&str> = text.lines().skip(usize::from(start > 0)).collect();
    lines
        .iter()
        .rev()
        .filter_map(|line| serde_json::from_str::<serde_json::Value>(line).ok())
        .find_map(|step| step.get("cwd")?.as_str().map(PathBuf::from))
}

/// What a look for a new conversation found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Found {
    /// Exactly one conversation fits.
    One(String),
    /// None yet: Claude Code writes the file with the first message.
    None,
    /// More than one: guessing could give a terminal another's conversation.
    Many,
}

/// The conversation of a Claude Code started in `folder` at `since`: the
/// transcripts of that folder written to since then, less those already
/// known to be of other terminals (`taken`).
pub fn conversation_since(
    claude_dir: &Path,
    folder: &Path,
    since: SystemTime,
    taken: &[String],
) -> Found {
    let Some(name) = project_name(folder) else {
        return Found::None;
    };
    let Ok(entries) = fs::read_dir(claude_dir.join("projects").join(name)) else {
        return Found::None;
    };
    let mut fresh = entries.flatten().filter_map(|entry| {
        let path = entry.path();
        let id = path.file_stem()?.to_str()?.to_owned();
        let written = entry.metadata().ok()?.modified().ok()?;
        let fits = path.extension()? == "jsonl"
            && is_session_id(&id)
            && written >= since
            && !taken.contains(&id);
        fits.then_some(id)
    });
    match (fresh.next(), fresh.next()) {
        (Some(id), None) => Found::One(id),
        (None, _) => Found::None,
        (Some(_), Some(_)) => Found::Many,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    const ID: &str = "0f3c2a1e-9b8d-4c7e-a6f5-1d2e3c4b5a69";
    const OTHER: &str = "11111111-2222-4333-8444-555555555555";

    fn conversation(root: &Path, folder: &str, id: &str, lines: &[&str]) -> PathBuf {
        let dir = root.join("projects").join(folder);
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join(format!("{id}.jsonl"));
        fs::write(&path, lines.join("\n") + "\n").unwrap();
        path
    }

    #[test]
    fn its_folder_is_the_one_the_user_chose_or_the_home_one() {
        let home = Path::new("/home/ana");
        assert_eq!(claude_dir(None, Some(home)), Some(home.join(".claude")));
        assert_eq!(
            claude_dir(Some(" "), Some(home)),
            Some(home.join(".claude"))
        );
        assert_eq!(
            claude_dir(Some("/data/claude"), Some(home)),
            Some(PathBuf::from("/data/claude"))
        );
        assert_eq!(claude_dir(None, None), None);
    }

    #[test]
    fn only_a_uuid_names_a_file() {
        assert!(is_session_id(ID));
        assert!(!is_session_id("../../secret"));
        assert!(!is_session_id("0f3c2a1e9b8d4c7ea6f51d2e3c4b5a69"));
        assert!(!is_session_id("0f3c2a1e-9b8d-4c7e-a6f5-1d2e3c4b5a6g"));
        assert!(!is_session_id(""));
    }

    #[test]
    fn names_the_folder_the_way_claude_code_does() {
        assert_eq!(
            project_name(Path::new(r"C:\xampp\htdocs\xampp\Terminal_Duck")).as_deref(),
            Some("C--xampp-htdocs-xampp-Terminal-Duck"),
        );
        assert_eq!(
            project_name(Path::new("/home/ana/my app")).as_deref(),
            Some("-home-ana-my-app"),
        );
        assert_eq!(project_name(&PathBuf::from("a".repeat(201))), None);
    }

    #[test]
    fn finds_a_transcript_by_its_id_in_any_project() {
        let root = tempfile::tempdir().unwrap();
        let path = conversation(root.path(), "C--work", ID, &["{}"]);
        assert_eq!(transcript(root.path(), ID), Some(path));
        assert_eq!(transcript(root.path(), OTHER), None);
        assert_eq!(transcript(root.path(), "../x"), None);
    }

    #[test]
    fn the_folder_is_that_of_the_last_step() {
        let root = tempfile::tempdir().unwrap();
        let path = conversation(
            root.path(),
            "C--work",
            ID,
            &[
                r#"{"type":"user","cwd":"C:\\work"}"#,
                r#"{"type":"assistant","cwd":"C:\\work\\src"}"#,
                r#"{"type":"summary"}"#,
                "a line cut by a crash {\"cwd\":",
            ],
        );
        assert_eq!(last_folder(&path), Some(PathBuf::from(r"C:\work\src")));
    }

    #[test]
    fn reads_only_the_end_of_a_long_transcript() {
        let root = tempfile::tempdir().unwrap();
        let filler = format!(
            r#"{{"type":"tool","cwd":"C:\\old","text":"{}"}}"#,
            "x".repeat(4096)
        );
        let mut lines: Vec<&str> = vec![filler.as_str(); 100];
        lines.push(r#"{"type":"user","cwd":"C:\\new"}"#);
        let path = conversation(root.path(), "C--work", ID, &lines);
        assert!(fs::metadata(&path).unwrap().len() > TAIL);
        assert_eq!(last_folder(&path), Some(PathBuf::from(r"C:\new")));
    }

    #[test]
    fn no_folder_without_steps() {
        let root = tempfile::tempdir().unwrap();
        let path = conversation(root.path(), "C--work", ID, &[r#"{"type":"summary"}"#]);
        assert_eq!(last_folder(&path), None);
        assert_eq!(last_folder(&root.path().join("missing.jsonl")), None);
    }

    #[test]
    fn a_new_conversation_is_the_only_one_written_since_it_started() {
        let root = tempfile::tempdir().unwrap();
        let folder = Path::new(r"C:\work");
        let before = SystemTime::now() - Duration::from_secs(3600);
        // Nothing written yet: Claude Code waits for the first message.
        assert_eq!(
            conversation_since(root.path(), folder, before, &[]),
            Found::None
        );

        conversation(root.path(), "C--work", ID, &["{}"]);
        assert_eq!(
            conversation_since(root.path(), folder, before, &[]),
            Found::One(ID.to_owned())
        );
        // Written before it started: an older conversation.
        let later = SystemTime::now() + Duration::from_secs(3600);
        assert_eq!(
            conversation_since(root.path(), folder, later, &[]),
            Found::None
        );

        // Two fit: no guess. One of them is another terminal's: the other fits.
        conversation(root.path(), "C--work", OTHER, &["{}"]);
        assert_eq!(
            conversation_since(root.path(), folder, before, &[]),
            Found::Many
        );
        assert_eq!(
            conversation_since(root.path(), folder, before, &[OTHER.to_owned()]),
            Found::One(ID.to_owned())
        );
        // Another folder has its own conversations.
        assert_eq!(
            conversation_since(root.path(), Path::new(r"C:\other"), before, &[]),
            Found::None
        );
    }
}
