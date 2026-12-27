//! Suggestions and editing by selection only work if the mark a shell prints
//! after its prompt really reaches the terminal. That depends on the shell,
//! on how it is started and on the pseudo-terminal in between, so it is
//! checked here against the real thing, started exactly as the app does.

use std::sync::mpsc;
use std::time::{Duration, Instant};

use term_pty::{PtySession, SpawnOptions};
use term_shell::{detect_shells, install_support, prompt_marks, CwdScanner};

/// The mark that ends a prompt, without its terminator (shells differ on it).
const PROMPT_END: &str = "\x1b]133;B";
/// ConPTY asks where the cursor is at start and waits for this answer.
const CURSOR_QUERY: &str = "\x1b[6n";
const CURSOR_ANSWER: &[u8] = b"\x1b[1;1R";

/// Starts the detected shell `id` with its marks and returns what it printed
/// until its first prompt was complete. `None` when this machine lacks it.
fn first_prompt(id: &str) -> Option<String> {
    prompts(id, &[]).map(|mut outputs| outputs.remove(0))
}

/// Starts the detected shell `id` with its marks, waits for its first
/// prompt, then runs each of `commands` in turn. Returns what it printed up
/// to each complete prompt: the first one, then the one after each command.
/// `None` when this machine lacks it.
fn prompts(id: &str, commands: &[&str]) -> Option<Vec<String>> {
    let shell = detect_shells().into_iter().find(|shell| shell.id == id)?;
    // The start-up files some shells need, as the app writes them at start.
    let support = tempfile::tempdir().expect("a temporary folder");
    install_support(support.path()).expect("support files are written");
    let marks = prompt_marks(
        &shell.id,
        &|key| std::env::var(key).ok(),
        Some(support.path()),
    );
    let mut args = shell.args;
    args.extend(marks.args);

    let (tx, rx) = mpsc::channel::<Vec<u8>>();
    let mut session = PtySession::spawn(
        SpawnOptions {
            program: shell.program,
            args,
            cwd: None,
            env: marks.env,
            cols: 100,
            rows: 24,
        },
        move |bytes| {
            let _ = tx.send(bytes.to_vec());
        },
        |_| {},
    )
    .expect("shell starts");

    let mut outputs = Vec::new();
    for command in std::iter::once(None).chain(commands.iter().map(Some)) {
        if let Some(command) = command {
            session
                .write(format!("{command}\r").as_bytes())
                .expect("command is written");
        }
        let deadline = Instant::now() + Duration::from_secs(30);
        let mut output = String::new();
        while !output.contains(PROMPT_END) {
            assert!(
                Instant::now() < deadline,
                "{id} never marked its prompt; output: {output:?}"
            );
            if let Ok(chunk) = rx.recv_timeout(Duration::from_millis(200)) {
                let text = String::from_utf8_lossy(&chunk);
                if text.contains(CURSOR_QUERY) {
                    session.write(CURSOR_ANSWER).expect("answer is written");
                }
                output.push_str(&text);
            }
        }
        outputs.push(output);
    }
    Some(outputs)
}

/// How the last command ended, as the shell said it before its prompt
/// (`OSC 133 ; D ; code`): the code of the last such mark in `output`.
fn reported_status(output: &str) -> String {
    let at = output
        .rfind("\x1b]133;D;")
        .unwrap_or_else(|| panic!("the shell did not say how the command ended: {output:?}"));
    output[at + "\x1b]133;D;".len()..]
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '-')
        .collect()
}

/// The folder the shell said it was in before its first prompt. The status
/// bar of the app shows it, so it must arrive with every shell.
fn reported_folder(output: &str) -> String {
    CwdScanner::default()
        .feed(output.as_bytes())
        .unwrap_or_else(|| panic!("the shell did not say where it is: {output:?}"))
}

/// The mark must come right after the prompt text: it is where the user's
/// command starts on screen. Only the shells of Windows have a prompt whose
/// last character is known beforehand.
#[cfg(windows)]
fn assert_mark_follows(output: &str, prompt_tail: &str) {
    let mark = output.find(PROMPT_END).expect("mark is present");
    assert!(
        output[..mark].trim_end_matches(' ').ends_with(prompt_tail),
        "the mark does not follow the prompt: {output:?}"
    );
}

#[cfg(windows)]
#[test]
fn windows_powershell_marks_the_end_of_its_prompt() {
    let output = first_prompt("powershell").expect("Windows always has Windows PowerShell");

    assert_mark_follows(&output, ">");
    assert!(std::path::Path::new(&reported_folder(&output)).is_dir());
}

#[cfg(windows)]
#[test]
fn windows_powershell_says_how_each_command_ended() {
    let outputs = prompts(
        "powershell",
        &[
            "cmd /c exit 3",
            "Write-Output fine",
            "Get-Item C:\\no-such-file",
        ],
    )
    .expect("Windows always has Windows PowerShell");

    assert_eq!(reported_status(&outputs[0]), "0");
    // A program that fails gives its code; a command of PowerShell, 1.
    assert_eq!(reported_status(&outputs[1]), "3");
    assert_eq!(reported_status(&outputs[2]), "0");
    assert_eq!(reported_status(&outputs[3]), "1");
}

#[cfg(windows)]
#[test]
fn windows_powershell_leaves_the_failure_for_the_users_own_prompt() {
    // A prompt of the user's that shows whether the last command failed.
    let outputs = prompts(
        "powershell",
        &[
            "$Global:__termPrompt = { 'ok=' + $? + '> ' }",
            "cmd /c exit 2",
            "Write-Output fine",
        ],
    )
    .expect("Windows always has Windows PowerShell");

    assert!(outputs[2].contains("ok=False"), "{:?}", outputs[2]);
    assert_eq!(reported_status(&outputs[2]), "2");
    assert!(outputs[3].contains("ok=True"), "{:?}", outputs[3]);
}

#[cfg(windows)]
#[test]
fn cmd_marks_the_end_of_its_prompt() {
    let output = first_prompt("cmd").expect("Windows always has cmd");

    assert_mark_follows(&output, ">");
    assert!(std::path::Path::new(&reported_folder(&output)).is_dir());
}

#[test]
fn bash_marks_the_end_of_its_prompt_when_installed() {
    // Git Bash on Windows, plain bash elsewhere. Neither is guaranteed.
    let id = if cfg!(windows) { "git-bash" } else { "bash" };
    if let Some(output) = first_prompt(id) {
        assert!(output.contains(PROMPT_END));
        // Git Bash writes drives its own way (`/c/Users`), so only the
        // shape is checked here.
        assert!(reported_folder(&output).starts_with('/'));
    }
}

#[test]
fn bash_says_how_each_command_ended_when_installed() {
    let id = if cfg!(windows) { "git-bash" } else { "bash" };
    if let Some(outputs) = prompts(id, &["false", "true", "(exit 7)"]) {
        assert_eq!(reported_status(&outputs[1]), "1");
        assert_eq!(reported_status(&outputs[2]), "0");
        assert_eq!(reported_status(&outputs[3]), "7");
    }
}

#[cfg(unix)]
#[test]
fn zsh_and_fish_say_how_each_command_ended_when_installed() {
    for id in ["zsh", "fish"] {
        if let Some(outputs) = prompts(id, &["false", "true"]) {
            assert_eq!(reported_status(&outputs[1]), "1", "{id}");
            assert_eq!(reported_status(&outputs[2]), "0", "{id}");
        }
    }
}

#[cfg(unix)]
#[test]
fn zsh_and_fish_mark_the_end_of_their_prompt_when_installed() {
    for id in ["zsh", "fish"] {
        if let Some(output) = first_prompt(id) {
            assert!(output.contains(PROMPT_END), "{id}");
            assert!(
                std::path::Path::new(&reported_folder(&output)).is_dir(),
                "{id}"
            );
        }
    }
}
