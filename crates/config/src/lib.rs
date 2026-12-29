//! User configuration.
//!
//! One TOML file the user can read and edit by hand. Every key is optional and
//! falls back to a default, so a short or old file keeps working. [`watch`]
//! reports edits while the app runs.

use std::fs;
use std::path::{Path, PathBuf};

use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};

mod autopilot;
mod edit;
mod folders;
mod session;
mod templates;
mod theme;
mod workspace;

pub use autopilot::{
    add_rule, autopilot_example_path, autopilot_files_path, autopilot_plan_template,
    autopilot_template, valid_autopilot_key, valid_rule, AutopilotFiles, RuleSection,
    AUTOPILOT_FILE_MAX, AUTOPILOT_PLAN_TEMPLATE, AUTOPILOT_PLAN_TEMPLATE_EN, AUTOPILOT_TEMPLATE,
    AUTOPILOT_TEMPLATE_EN,
};
pub use edit::{set_language, set_table_value, set_top_value, toml_string};
pub use folders::{config_dir, data_dir, local_dir, tidy_data};
pub use session::{session_path, Session, SessionAgent, SessionTab, MAX_SCREEN_LINES};
pub use templates::{
    apply_template, offered_templates, templates, OfferedTemplate, Template, TemplateLook,
};
pub use term_lang::Lang;
pub use theme::{Theme, ANSI_NAMES};
pub use workspace::{
    workspace_path, BoardLink, NamedSet, Project, SavedTerminal, TerminalSet, Workspace,
};

/// Format version this build writes and understands.
pub const CURRENT_VERSION: u32 = 1;

/// The commented file written on first run. It must parse to [`Config::default`].
pub const DEFAULT_TOML: &str = include_str!("default.toml");
/// The same file with its comments in English. The same values, but for the
/// template of the tabs, written with the English gaps (`{task}`).
pub const DEFAULT_TOML_EN: &str = include_str!("default.en.toml");

/// The commented file of `lang`.
pub fn default_toml(lang: Lang) -> &'static str {
    match lang {
        Lang::Es => DEFAULT_TOML,
        Lang::En => DEFAULT_TOML_EN,
    }
}

/// Folder name under the system configuration directory.
pub(crate) const APP_DIR: &str = "terminal";

/// Why the configuration could not be loaded or watched.
#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("could not read or write the configuration file: {0}")]
    Io(#[from] std::io::Error),
    #[error("the configuration file is not valid: {0}")]
    Parse(#[from] toml::de::Error),
    #[error("the configuration file is version {0}, but this build only understands up to version {CURRENT_VERSION}")]
    UnsupportedVersion(u32),
    #[error("could not watch the configuration file: {0}")]
    Watch(#[from] notify::Error),
    #[error("there is no template named `{0}`")]
    UnknownTemplate(String),
    #[error("the saved projects could not be read or written: {0}")]
    Workspace(serde_json::Error),
    #[error("the last session could not be read or written: {0}")]
    Session(serde_json::Error),
}

/// Everything the user can configure.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Config {
    pub version: u32,
    /// The language of the app. `None` until the user picks one: the app
    /// asks the first time it opens, and speaks the system's meanwhile.
    pub language: Option<Lang>,
    /// Id of the shell for new tabs. `None` means the first one detected.
    pub default_shell: Option<String>,
    /// Folder the terminals outside projects start in. `None`, or a folder
    /// that is gone, means the home folder.
    pub start_folder: Option<String>,
    /// Lines of history kept per tab.
    pub scrollback: u32,
    /// Space between the text and the edge of the window, in pixels.
    pub padding: u16,
    /// On Windows, lets PowerShell and cmd find the Unix tools that come
    /// with Git for Windows (`grep`, `ls`, `cat`...).
    pub linux_commands: bool,
    pub font: Font,
    pub cursor: Cursor,
    pub theme: Theme,
    pub background: Background,
    pub input: Input,
    pub updates: Updates,
    pub notifications: Notifications,
    pub autopilot: Autopilot,
    pub session: SessionOptions,
    pub tabs: TabOptions,
    pub sets: SetOptions,
    pub claude_code: ClaudeCode,
    pub log: LogOptions,
    /// Shortcuts the user changed: action (`new-tab`, `paste`…) to its keys
    /// (`Ctrl+Alt+T`). The window knows the actions and checks the keys.
    pub shortcuts: std::collections::BTreeMap<String, String>,
    /// Extra entries for the new-tab menu: any agent or tool that starts
    /// with a command.
    pub agents: Vec<CustomAgent>,
}

/// Help while typing a command.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Input {
    /// Suggest an earlier command that starts like the one being typed, or
    /// a common command when nothing remembered fits.
    pub suggestions: bool,
    /// Explain the command being typed and warn about likely mistakes, in a
    /// line under the terminal.
    pub hints: bool,
    /// How many commands are remembered. Zero remembers none.
    pub history_size: u32,
    /// Key that, held down, selects text of the command with the arrows.
    pub select_with: SelectWith,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SelectWith {
    Ctrl,
    Shift,
}

/// A command the user wants one click away, for example an AI agent that
/// the app does not know.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CustomAgent {
    /// Name shown in the menu and on the tab.
    pub name: String,
    /// What to type in the shell to start it.
    pub command: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Font {
    /// CSS font list: the first available family wins. Unifont (the pixel
    /// letters of old consoles, with nearly every character) and JetBrains
    /// Mono ship with the app, so they are available on every system.
    pub family: String,
    pub size: u16,
    /// Height of a row as a multiple of the font size.
    pub line_height: f32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Cursor {
    pub style: CursorStyle,
    pub blink: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CursorStyle {
    Block,
    Bar,
    Underline,
}

/// New versions of the app, from its releases on GitHub.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Updates {
    /// Look for a new version at start and every few hours. Off, the app
    /// never contacts GitHub by itself.
    pub check: bool,
}

impl Default for Updates {
    fn default() -> Self {
        Self { check: true }
    }
}

/// How the terminal tells the user that an AI agent waits for their permission.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Notifications {
    /// The squeak of a rubber duck when an agent starts to wait.
    pub sound: bool,
    /// Its volume, from 0 (silent) to 1.
    pub volume: f32,
    /// The number of waiting agents on the tabs, the projects and the taskbar.
    pub badge: bool,
    /// A notification of the system with what the agent asks, while the
    /// window is not the one in use.
    pub system: bool,
    /// The same squeak, notification and marks when an agent finishes its
    /// work and waits for the next message, with a «:D» instead of a number.
    pub done: bool,
    /// The same when a command that took a while, or the work of an agent,
    /// ends in an error: a duck under a storm cloud, and «:(».
    pub failed: bool,
}

impl Default for Notifications {
    fn default() -> Self {
        Self {
            sound: true,
            volume: 0.5,
            badge: true,
            system: true,
            done: true,
            failed: true,
        }
    }
}

/// The autopilot, beyond its rules files (see `autopilot`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Autopilot {
    /// While the user plans with an agent, the terminal offers to prepare
    /// the rules of the project's autopilot from the plan.
    pub suggest_on_plan: bool,
}

impl Default for Autopilot {
    fn default() -> Self {
        Self {
            suggest_on_plan: true,
        }
    }
}

/// What comes back of the last run when the app opens again (see `Session`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct SessionOptions {
    /// The text each shell had on screen, shown dimmed above the new one.
    /// It can hold secrets: it stays on this machine, and goes with the
    /// terminal when the user closes it.
    pub restore_screen: bool,
}

impl Default for SessionOptions {
    fn default() -> Self {
        Self {
            restore_screen: true,
        }
    }
}

/// What the tabs show besides their name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct TabOptions {
    /// The folder each terminal works in, after its name: inside its
    /// project, written from the project (`ui/src`).
    pub show_folder: bool,
    /// The name of a terminal the user has not named, with gaps the app
    /// fills: `{tarea}` (what it does), `{agente}`, `{comando}` and
    /// `{shell}`. A name the user chose always wins.
    pub title: String,
}

impl Default for TabOptions {
    fn default() -> Self {
        Self {
            show_folder: true,
            title: "{tarea}".to_owned(),
        }
    }
}

/// What a new set of terminals brings.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct SetOptions {
    /// A new set turns on the tools of the agents, if they are off: the
    /// browser and the other terminals (and, with DuckBord, its boards), so
    /// the agents of the set are ready to work with them.
    pub agent_tools: bool,
}

impl Default for SetOptions {
    fn default() -> Self {
        Self { agent_tools: true }
    }
}

/// How Claude Code runs in the terminals of the app.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ClaudeCode {
    /// Claude Code draws its classic view, which leaves the conversation in
    /// the history of the terminal, where the bar scrolls through it. Its
    /// full-screen view draws on a screen of its own, with no history.
    pub classic_view: bool,
}

impl Default for ClaudeCode {
    fn default() -> Self {
        Self { classic_view: true }
    }
}

/// The log of the app (see `term-diagnostics`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct LogOptions {
    /// The least an event must matter to be written: `info`, `warn` or
    /// `error`. The history of faults keeps every warning and error.
    pub level: String,
}

impl Default for LogOptions {
    fn default() -> Self {
        Self {
            level: "info".to_owned(),
        }
    }
}

/// A picture behind the text.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Background {
    /// Path of the image file. Empty means no image.
    pub image: String,
    /// How much the background colour covers the image: 0 shows the whole
    /// image, 1 hides it. Text stays readable only with enough of it.
    pub dim: f32,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            version: CURRENT_VERSION,
            language: None,
            default_shell: None,
            start_folder: None,
            scrollback: 5000,
            padding: 4,
            linux_commands: true,
            font: Font::default(),
            cursor: Cursor::default(),
            theme: Theme::default(),
            background: Background::default(),
            input: Input::default(),
            updates: Updates::default(),
            notifications: Notifications::default(),
            autopilot: Autopilot::default(),
            session: SessionOptions::default(),
            tabs: TabOptions::default(),
            sets: SetOptions::default(),
            claude_code: ClaudeCode::default(),
            log: LogOptions::default(),
            shortcuts: std::collections::BTreeMap::new(),
            agents: Vec::new(),
        }
    }
}

impl Default for Font {
    fn default() -> Self {
        Self {
            family:
                "Unifont, JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace"
                    .into(),
            // Unifont is drawn on a grid of 16 pixels: sharp at 16 and 32.
            size: 16,
            line_height: 1.0,
        }
    }
}

impl Default for Cursor {
    fn default() -> Self {
        Self {
            style: CursorStyle::Block,
            blink: true,
        }
    }
}

impl Default for Background {
    fn default() -> Self {
        Self {
            image: String::new(),
            dim: 0.75,
        }
    }
}

impl Default for Input {
    fn default() -> Self {
        Self {
            suggestions: true,
            hints: true,
            history_size: 1000,
            select_with: SelectWith::Shift,
        }
    }
}

impl Config {
    /// Reads a configuration from TOML text. Missing keys take their default.
    pub fn parse(text: &str) -> Result<Self, ConfigError> {
        let config: Config = toml::from_str(text)?;
        // A newer file may give old keys a new meaning; guessing would be worse
        // than saying so.
        if config.version > CURRENT_VERSION {
            return Err(ConfigError::UnsupportedVersion(config.version));
        }
        Ok(config)
    }
}

/// Where the configuration file lives on this system, if it has a
/// configuration directory at all.
pub fn default_path() -> Option<PathBuf> {
    Some(dirs::config_dir()?.join(APP_DIR).join("config.toml"))
}

/// Loads the file at `path`. On first run it writes the commented default
/// file, so the user has something to edit.
pub fn load_or_create(path: &Path, lang: Lang) -> Result<Config, ConfigError> {
    if !path.exists() {
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(path, default_toml(lang))?;
    }
    let mut text = fs::read_to_string(path)?;
    if let Some(updated) = adopt_defaults(&text) {
        // A file that cannot be written keeps its old look: not worth
        // stopping the terminal for.
        if fs::write(path, &updated).is_ok() {
            text = updated;
        }
    }
    Config::parse(&text)
}

/// The theme lines of the file older builds wrote on first run, when the
/// default look was the dark one.
const OLD_THEME_LINES: [&str; 2] = [
    "# Tema de partida: \"dark\", \"light\" o \"high-contrast\".",
    "preset = \"dark\"",
];
/// What replaces them: the lines of the file written today.
const THEME_LINES: [&str; 3] = [
    "# Tema de partida: \"console\" (blanco sobre negro, como la consola de un",
    "# router), \"dark\", \"light\" o \"high-contrast\".",
    "preset = \"console\"",
];

/// `text` with the default look of today, when it still carries the theme
/// lines an older build wrote: that user never chose a theme, they were
/// given one. `None` when there is nothing to change.
///
/// A file where the user picked a theme, by hand or with a template, no
/// longer has those two lines together and is left alone. So is this file
/// after the change: choosing "dark" later sticks.
pub fn adopt_default_theme(text: &str) -> Option<String> {
    replace_lines(text, &OLD_THEME_LINES, &THEME_LINES)
}

/// The font lines of the file older builds wrote on first run, when the
/// default letter was the modern one.
const OLD_FONT_LINES: [&str; 7] = [
    "# Se usa la primera fuente de la lista que esté disponible. JetBrains Mono",
    "# viene incluida en la terminal; las demás deben estar instaladas en el equipo.",
    "family = \"JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace\"",
    "# Tamaño base. Ctrl + y Ctrl - lo cambian mientras trabajas; Ctrl 0 vuelve a este valor.",
    "size = 14",
    "# Alto de cada línea, como múltiplo del tamaño de la fuente.",
    "line_height = 1.2",
];
/// The font lines of the file version 0.1A wrote: VT323 at 20 pixels. Too
/// large, and short of the characters AI agents draw, which then came from
/// a wider font and spilled over the next cell.
const VT323_FONT_LINES: [&str; 11] = [
    "# Se usa la primera fuente de la lista que esté disponible. VT323 (letra de",
    "# píxeles, como la de una terminal antigua) y JetBrains Mono vienen incluidas",
    "# en la terminal; las demás deben estar instaladas en el equipo.",
    "family = \"VT323, JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace\"",
    "# Para una letra moderna, cambia la línea de arriba por esta, con size = 14",
    "# y line_height = 1.2:",
    "# family = \"JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace\"",
    "# Tamaño base. Ctrl + y Ctrl - lo cambian mientras trabajas; Ctrl 0 vuelve a este valor.",
    "size = 20",
    "# Alto de cada línea, como múltiplo del tamaño de la fuente.",
    "line_height = 1.0",
];
/// What replaces them: the lines of the file written today.
const FONT_LINES: [&str; 11] = [
    "# Se usa la primera fuente de la lista que esté disponible. Unifont (letra de",
    "# píxeles de las consolas antiguas, con casi todos los caracteres) y JetBrains",
    "# Mono vienen incluidas en la terminal; las demás deben estar instaladas.",
    "family = \"Unifont, JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace\"",
    "# Unifont se ve nítida en 16 y en 32. Para una letra moderna, cambia la línea",
    "# de family por esta, con size = 14 y line_height = 1.2:",
    "# family = \"JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace\"",
    "# Tamaño base. Ctrl + y Ctrl - lo cambian mientras trabajas; Ctrl 0 vuelve a este valor.",
    "size = 16",
    "# Alto de cada línea, como múltiplo del tamaño de la fuente.",
    "line_height = 1.0",
];

/// The same for the letter: `text` with the pixel font of today, when it
/// still carries, whole and untouched, the font lines an older build wrote.
/// One changed value (a size the user liked) and the file is left alone.
pub fn adopt_default_font(text: &str) -> Option<String> {
    replace_lines(text, &OLD_FONT_LINES, &FONT_LINES)
        .or_else(|| replace_lines(text, &VT323_FONT_LINES, &FONT_LINES))
}

/// `text` with every default an older build wrote brought up to date, or
/// `None` when there is nothing to change.
pub fn adopt_defaults(text: &str) -> Option<String> {
    let mut updated: Option<String> = None;
    for adopt in [
        adopt_default_theme,
        adopt_default_font,
        adopt_default_padding,
        drop_test_browser,
    ] {
        if let Some(next) = adopt(updated.as_deref().unwrap_or(text)) {
            updated = Some(next);
        }
    }
    updated
}

/// The margin older builds wrote: 8 pixels, which left an empty band around
/// the terminal.
const OLD_PADDING_LINES: [&str; 2] = [
    "# Margen entre el texto y el borde de la ventana, en píxeles.",
    "padding = 8",
];
/// What replaces it: the lines of the file written today.
const PADDING_LINES: [&str; 2] = [
    "# Margen entre el texto y el borde de la ventana, en píxeles.",
    "padding = 4",
];

/// The same for the margin around the terminal.
pub fn adopt_default_padding(text: &str) -> Option<String> {
    replace_lines(text, &OLD_PADDING_LINES, &PADDING_LINES)
}

/// The section of the test browser that builds up to 0.1A wrote. The
/// browser is gone from the app, and so is its port.
const TEST_BROWSER_LINES: [&str; 4] = [
    "",
    "[browser]",
    "# Puerto local del navegador de pruebas que controlan los agentes de IA.",
    "port = 9333",
];

/// `text` without the section of the test browser, when it is there whole
/// and untouched. A port the user changed is left: it is ignored anyway.
pub fn drop_test_browser(text: &str) -> Option<String> {
    replace_lines(text, &TEST_BROWSER_LINES, &[])
}

/// `text` with the lines `old`, found together and in order, replaced by
/// `new`. `None` when they are not there. The file keeps its line endings.
fn replace_lines(text: &str, old: &[&str], new: &[&str]) -> Option<String> {
    let lines: Vec<&str> = text.split_inclusive('\n').collect();
    let at = lines.windows(old.len()).position(|found| {
        found
            .iter()
            .zip(old)
            .all(|(line, wanted)| line.trim_end() == *wanted)
    })?;
    let ending = if lines[at].ends_with("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let mut updated: String = lines[..at].concat();
    for line in new {
        updated.push_str(line);
        updated.push_str(ending);
    }
    updated.push_str(&lines[at + old.len()..].concat());
    Some(updated)
}

/// Keeps a file watch alive. The watch stops when this value is dropped.
pub struct ConfigWatcher {
    _watcher: RecommendedWatcher,
}

/// Calls `on_change` each time the content of the file at `path` changes.
///
/// A file with an error is reported as `Err`, so the caller can keep the last
/// good configuration and tell the user what is wrong.
pub fn watch<F>(path: &Path, on_change: F) -> Result<ConfigWatcher, ConfigError>
where
    F: Fn(Result<Config, ConfigError>) + Send + 'static,
{
    let file = path.to_path_buf();
    let folder = path
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(|| PathBuf::from("."));
    let mut last_text = fs::read_to_string(path).ok();

    let mut watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        let Ok(event) = event else { return };
        let about_our_file = event
            .paths
            .iter()
            .any(|changed| changed.file_name() == file.file_name());
        if !about_our_file {
            return;
        }
        // Editors save in several steps (truncate, write, rename). A missing
        // or empty file is one of those steps, not a real edit.
        let Ok(text) = fs::read_to_string(&file) else {
            return;
        };
        if text.trim().is_empty() || last_text.as_deref() == Some(text.as_str()) {
            return;
        }
        on_change(Config::parse(&text));
        last_text = Some(text);
    })?;

    // Watch the folder, not the file: many editors replace the file on save,
    // and a watch on the old file would go silent.
    watcher.watch(&folder, RecursiveMode::NonRecursive)?;
    Ok(ConfigWatcher { _watcher: watcher })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::time::Duration;

    #[test]
    fn default_file_matches_the_defaults() {
        assert_eq!(Config::parse(DEFAULT_TOML).unwrap(), Config::default());
    }

    #[test]
    fn the_english_file_has_the_same_values_and_the_english_gaps() {
        let mut english = Config::parse(DEFAULT_TOML_EN).unwrap();
        assert_eq!(english.tabs.title, "{task}");
        english.tabs.title = Config::default().tabs.title;
        assert_eq!(english, Config::default());
        // The same settings, in the same order, each with its comment.
        let keys = |text: &str| -> Vec<String> {
            text.lines()
                .filter(|l| !l.trim_start().starts_with('#') && !l.trim().is_empty())
                .map(|l| l.split('=').next().unwrap().trim().to_string())
                .collect()
        };
        assert_eq!(keys(DEFAULT_TOML), keys(DEFAULT_TOML_EN));
        assert!(!DEFAULT_TOML_EN.contains(['á', 'é', 'í', 'ó', 'ú', 'ñ']));
    }

    #[test]
    fn the_language_is_read_and_anything_else_is_an_error() {
        assert_eq!(
            Config::parse("language = \"en\"").unwrap().language,
            Some(Lang::En)
        );
        assert_eq!(Config::parse("").unwrap().language, None);
        assert!(Config::parse("language = \"fr\"").is_err());
    }

    #[test]
    fn missing_keys_take_their_default() {
        let config = Config::parse("[theme]\nbackground = \"#000000\"\n").unwrap();

        assert_eq!(config.theme.background, "#000000");
        assert_eq!(config.theme.foreground, Theme::default().foreground);
        assert_eq!(config.font, Font::default());
    }

    #[test]
    fn reads_cursor_and_background_settings() {
        let config = Config::parse(
            "[cursor]
style = 'bar'
blink = false
[background]
image = 'C:/fondos/noche.png'
dim = 0.5
",
        )
        .unwrap();

        assert_eq!(config.cursor.style, CursorStyle::Bar);
        assert!(!config.cursor.blink);
        assert_eq!(config.background.image, "C:/fondos/noche.png");
        assert_eq!(config.background.dim, 0.5);
    }

    #[test]
    fn the_screen_comes_back_unless_the_user_says_no() {
        assert!(Config::default().session.restore_screen);
        let config = Config::parse(
            "[session]
restore_screen = false
",
        )
        .unwrap();
        assert!(!config.session.restore_screen);
    }

    #[test]
    fn tabs_show_their_folder_and_claude_code_its_classic_view_unless_the_user_says_no() {
        let config = Config::default();
        assert!(config.tabs.show_folder);
        assert_eq!(config.tabs.title, "{tarea}");
        assert!(config.claude_code.classic_view);
        let config = Config::parse(
            "[tabs]
show_folder = false
title = \"{agente}: {tarea}\"

[claude_code]
classic_view = false
",
        )
        .unwrap();
        assert!(!config.tabs.show_folder);
        assert_eq!(config.tabs.title, "{agente}: {tarea}");
        assert!(!config.claude_code.classic_view);
    }

    #[test]
    fn notifications_can_be_quiet() {
        assert!(Config::default().notifications.sound);
        let config = Config::parse("[notifications]\nsound = false\nvolume = 0.2\n").unwrap();

        assert!(!config.notifications.sound);
        assert_eq!(config.notifications.volume, 0.2);
        assert!(config.notifications.badge);
        assert!(config.notifications.done);
        let config = Config::parse("[notifications]\ndone = false\n").unwrap();
        assert!(!config.notifications.done);
        assert!(config.notifications.sound);
        assert!(config.notifications.failed);
        let config = Config::parse("[notifications]\nfailed = false\n").unwrap();
        assert!(!config.notifications.failed);
        assert!(config.notifications.done);
    }

    #[test]
    fn a_new_set_may_leave_the_agents_alone() {
        assert!(Config::default().sets.agent_tools);
        let config = Config::parse("[sets]\nagent_tools = false\n").unwrap();
        assert!(!config.sets.agent_tools);
    }

    #[test]
    fn updates_can_be_turned_off() {
        assert!(Config::default().updates.check);
        let config = Config::parse("[updates]\ncheck = false\n").unwrap();

        assert!(!config.updates.check);
    }

    #[test]
    fn reads_input_settings() {
        let config = Config::parse(
            "[input]
suggestions = false
hints = false
history_size = 0
select_with = 'ctrl'
",
        )
        .unwrap();

        assert!(!config.input.suggestions);
        assert!(!config.input.hints);
        assert_eq!(config.input.history_size, 0);
        assert_eq!(config.input.select_with, SelectWith::Ctrl);
    }

    #[test]
    fn linux_commands_can_be_turned_off() {
        let config = Config::parse("linux_commands = false\n").unwrap();

        assert!(Config::default().linux_commands);
        assert!(!config.linux_commands);
    }

    #[test]
    fn an_unknown_cursor_style_is_an_error() {
        assert!(Config::parse(
            "[cursor]
style = 'wave'
"
        )
        .is_err());
    }

    #[test]
    fn a_theme_typo_is_reported_as_a_parse_error() {
        assert!(matches!(
            Config::parse(
                "[theme]
preset = 'neon'
"
            ),
            Err(ConfigError::Parse(_))
        ));
    }

    #[test]
    fn reads_agents_added_by_the_user() {
        let config =
            Config::parse("[[agents]]\nname = \"Aider\"\ncommand = \"aider --model sonnet\"\n")
                .unwrap();

        assert_eq!(config.agents.len(), 1);
        assert_eq!(config.agents[0].name, "Aider");
        assert_eq!(config.agents[0].command, "aider --model sonnet");
    }

    #[test]
    fn an_agent_without_a_command_is_an_error() {
        assert!(Config::parse("[[agents]]\nname = \"Aider\"\n").is_err());
    }

    #[test]
    fn unknown_keys_are_ignored_so_old_builds_read_new_files() {
        assert!(Config::parse("some_future_key = true\n").is_ok());
    }

    #[test]
    fn a_newer_version_is_rejected() {
        let error = Config::parse("version = 99\n").unwrap_err();

        assert!(matches!(error, ConfigError::UnsupportedVersion(99)));
    }

    #[test]
    fn invalid_toml_is_an_error() {
        assert!(matches!(
            Config::parse("font = "),
            Err(ConfigError::Parse(_))
        ));
    }

    #[test]
    fn first_run_writes_the_default_file() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("nested").join("config.toml");

        let config = load_or_create(&path, Lang::Es).unwrap();

        assert_eq!(config, Config::default());
        assert_eq!(fs::read_to_string(&path).unwrap(), DEFAULT_TOML);

        let english = folder.path().join("en").join("config.toml");
        load_or_create(&english, Lang::En).unwrap();
        assert_eq!(fs::read_to_string(&english).unwrap(), DEFAULT_TOML_EN);
    }

    #[test]
    fn a_file_with_the_old_default_theme_gets_the_new_one() {
        let old = "padding = 8\r\n[theme]\r\n# Tema de partida: \"dark\", \"light\" o \"high-contrast\".\r\npreset = \"dark\"\r\n# background = \"#14161b\"\r\n";

        let updated = adopt_default_theme(old).unwrap();

        assert_eq!(Config::parse(&updated).unwrap().theme, Theme::default());
        assert!(updated.starts_with("padding = 8\r\n[theme]\r\n# Tema de partida: \"console\""));
        assert!(updated.ends_with("preset = \"console\"\r\n# background = \"#14161b\"\r\n"));
        // Done once: the new file is not touched again.
        assert_eq!(adopt_default_theme(&updated), None);
    }

    #[test]
    fn a_file_with_the_old_default_font_gets_the_pixel_one() {
        let old = format!("[font]\n{}\n\n[cursor]\n", OLD_FONT_LINES.join("\n"));

        let updated = adopt_defaults(&old).unwrap();

        assert_eq!(Config::parse(&updated).unwrap().font, Font::default());
        assert!(updated.ends_with("line_height = 1.0\n\n[cursor]\n"));
        assert_eq!(adopt_defaults(&updated), None);
    }

    #[test]
    fn the_font_lines_written_today_are_the_ones_of_the_default_file() {
        assert!(DEFAULT_TOML
            .replace("\r\n", "\n")
            .contains(&FONT_LINES.join("\n")));
    }

    #[test]
    fn a_font_the_user_changed_is_kept() {
        let old =
            format!("[font]\n{}\n", OLD_FONT_LINES.join("\n")).replace("size = 14", "size = 16");

        assert_eq!(adopt_defaults(&old), None);

        let pixel =
            format!("[font]\n{}\n", VT323_FONT_LINES.join("\n")).replace("size = 20", "size = 24");
        assert_eq!(adopt_defaults(&pixel), None);
    }

    #[test]
    fn a_margin_the_user_changed_is_kept() {
        let margin = OLD_PADDING_LINES
            .join("\n")
            .replace("padding = 8", "padding = 12");

        assert_eq!(adopt_defaults(&margin), None);
    }

    #[test]
    fn every_old_default_moves_at_once() {
        let old = format!(
            "{}\n\n[font]\n{}\n",
            OLD_PADDING_LINES.join("\n"),
            VT323_FONT_LINES.join("\n")
        );

        let config = Config::parse(&adopt_defaults(&old).unwrap()).unwrap();

        assert_eq!(config.padding, Config::default().padding);
        assert_eq!(config.font, Font::default());
    }

    #[test]
    fn the_lines_written_today_are_the_ones_of_the_default_file() {
        assert!(DEFAULT_TOML
            .replace("\r\n", "\n")
            .contains(&PADDING_LINES.join("\n")));
    }

    #[test]
    fn the_pixel_font_of_0_1a_moves_to_unifont() {
        let old = format!("[font]\n{}\n\n[cursor]\n", VT323_FONT_LINES.join("\n"));

        let updated = adopt_defaults(&old).unwrap();

        assert_eq!(Config::parse(&updated).unwrap().font, Font::default());
        assert_eq!(adopt_defaults(&updated), None);
    }

    #[test]
    fn the_section_of_the_test_browser_goes_away() {
        let old = format!("dim = 0.75\n{}\n\n[input]\n", TEST_BROWSER_LINES.join("\n"));

        let updated = adopt_defaults(&old).unwrap();

        assert_eq!(updated, "dim = 0.75\n\n[input]\n");
        assert_eq!(adopt_defaults(&updated), None);
        // A port the user chose stays, and is ignored.
        assert_eq!(drop_test_browser(&old.replace("9333", "9400")), None);
    }

    #[test]
    fn a_theme_the_user_chose_is_kept() {
        // Chosen by hand: the comment of the old file is gone or the lines differ.
        assert_eq!(adopt_default_theme("[theme]\npreset = \"dark\"\n"), None);
        assert_eq!(
            adopt_default_theme(
                "# Tema de partida: \"dark\", \"light\" o \"high-contrast\".\npreset = \"light\"\n"
            ),
            None
        );
        assert_eq!(adopt_default_theme(DEFAULT_TOML), None);
    }

    #[test]
    fn an_old_file_on_disk_is_updated_when_loaded() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("config.toml");
        fs::write(
            &path,
            "[theme]\n# Tema de partida: \"dark\", \"light\" o \"high-contrast\".\npreset = \"dark\"\n",
        )
        .unwrap();

        let config = load_or_create(&path, Lang::Es).unwrap();

        assert_eq!(config.theme, Theme::default());
        assert!(fs::read_to_string(&path)
            .unwrap()
            .ends_with("preset = \"console\"\n"));
    }

    #[test]
    fn watch_reports_an_edit() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("config.toml");
        load_or_create(&path, Lang::Es).unwrap();
        let (tx, rx) = mpsc::channel();
        let _watcher = watch(&path, move |change| {
            let _ = tx.send(change);
        })
        .unwrap();

        fs::write(&path, "scrollback = 42\n").unwrap();

        let change = rx
            .recv_timeout(Duration::from_secs(15))
            .expect("the edit is reported");
        assert_eq!(change.unwrap().scrollback, 42);
    }
}
