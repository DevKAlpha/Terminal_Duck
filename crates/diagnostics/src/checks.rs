//! «Comprobar ahora»: what the app measured about itself, judged and said
//! in words the user reads.

use serde::Serialize;
use term_lang::{tr, trf};

/// A start slower than this is worth a warning, in ms.
pub const SLOW_START_MS: u64 = 5000;
/// A shell that takes longer than this to open is worth a warning, in ms.
pub const SLOW_SPAWN_MS: u64 = 2000;

/// How a check went.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Verdict {
    Ok,
    Warn,
    Error,
}

/// One check, ready to show.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Check {
    pub id: &'static str,
    /// What was checked: «Configuración».
    pub label: &'static str,
    pub verdict: Verdict,
    /// What was found, in a sentence.
    pub detail: String,
}

/// What the app measured. `None` where there was nothing to measure (no
/// folder for the configuration, for example).
#[derive(Debug, Clone, Default)]
pub struct Measured {
    /// Whether the configuration file reads.
    pub config: Option<Result<(), String>>,
    /// Whether a file can be written in the folder of the configuration,
    /// and in the folder of the data.
    pub config_dir: Option<Result<(), String>>,
    pub data_dir: Option<Result<(), String>>,
    /// The shells found, by name.
    pub shells: Vec<String>,
    /// The shell the configuration names for new tabs, and whether it is
    /// on this machine.
    pub default_shell: Option<(String, bool)>,
    /// Whether the start-up files that mark the prompt are in place.
    pub prompt_marks: bool,
    /// The version of the web view, or why it could not be read.
    pub webview: Option<Result<String, String>>,
    /// The commands remembered, or why the history does not read.
    pub history: Option<Result<usize, String>>,
    /// Whether a session is saved, or why it does not read.
    pub session: Option<Result<bool, String>>,
    /// Whether the app looks for new versions, and how its last look went.
    pub updates_on: bool,
    pub last_update: Option<Result<(), String>>,
    /// The time from start to the window drawn, in ms.
    pub startup_ms: Option<u64>,
}

/// Each measure as a check.
pub fn judge(m: &Measured) -> Vec<Check> {
    use Verdict::{Error, Ok as Good, Warn};
    let mut checks = Vec::new();
    let mut add = |id, label, verdict, detail: String| {
        checks.push(Check {
            id,
            label,
            verdict,
            detail,
        });
    };

    match &m.config {
        Some(Ok(())) => add(
            "config",
            tr!("Configuración", "Settings"),
            Good,
            tr!("config.toml se lee bien.", "config.toml reads well.").into(),
        ),
        Some(Err(error)) => add(
            "config",
            tr!("Configuración", "Settings"),
            Error,
            trf!(
                "config.toml tiene un error: {error}. Se usa la última configuración buena.",
                "config.toml has an error: {error}. The last good settings are used."
            ),
        ),
        None => add(
            "config",
            tr!("Configuración", "Settings"),
            Warn,
            tr!(
                "No hay carpeta para la configuración: se usan los valores de fábrica.",
                "There is no folder for the settings: the factory values are used."
            )
            .into(),
        ),
    }
    for (id, label, folder) in [
        (
            "config_dir",
            tr!("Carpeta de la configuración", "Folder of the settings"),
            &m.config_dir,
        ),
        (
            "data_dir",
            tr!("Carpeta de los datos", "Folder of the data"),
            &m.data_dir,
        ),
    ] {
        match folder {
            Some(Ok(())) => add(
                id,
                label,
                Good,
                tr!("Se puede escribir en ella.", "It can be written to.").into(),
            ),
            Some(Err(error)) => add(
                id,
                label,
                Error,
                trf!(
                    "No se puede escribir en ella: {error}",
                    "It cannot be written to: {error}"
                ),
            ),
            None => add(
                id,
                label,
                Warn,
                tr!("No se encontró la carpeta.", "The folder was not found.").into(),
            ),
        }
    }
    if m.shells.is_empty() {
        add(
            "shells",
            "Shells",
            Error,
            tr!("No se encontró ningún shell.", "No shell was found.").into(),
        );
    } else {
        add("shells", "Shells", Good, m.shells.join(", "));
    }
    match &m.default_shell {
        Some((id, true)) => add(
            "default_shell",
            tr!("Shell por defecto", "Default shell"),
            Good,
            id.clone(),
        ),
        Some((id, false)) => add(
            "default_shell",
            tr!("Shell por defecto", "Default shell"),
            Warn,
            trf!(
                "«{id}» no está en este equipo: se abre el primero que se encontró.",
                "«{id}» is not on this computer: the first one found opens."
            ),
        ),
        None => add(
            "default_shell",
            tr!("Shell por defecto", "Default shell"),
            Good,
            match m.shells.first() {
                Some(first) => trf!(
                    "El primero que se encontró: {first}.",
                    "The first one found: {first}."
                ),
                None => tr!("Ninguno.", "None.").into(),
            },
        ),
    }
    if m.prompt_marks {
        add(
            "prompt_marks",
            tr!("Marcas del prompt", "Prompt marks"),
            Good,
            tr!(
                "Instaladas: las sugerencias y la edición del comando funcionan.",
                "Installed: the suggestions and the editing of the command work."
            )
            .into(),
        );
    } else {
        add(
            "prompt_marks",
            tr!("Marcas del prompt", "Prompt marks"),
            Warn,
            tr!(
                "No se pudieron instalar: algunos shells se abren sin sugerencias.",
                "They could not be installed: some shells open without suggestions."
            )
            .into(),
        );
    }
    match &m.webview {
        Some(Ok(version)) => add("webview", "WebView2", Good, version.clone()),
        Some(Err(error)) => add(
            "webview",
            "WebView2",
            Error,
            trf!(
                "No se pudo leer su versión: {error}",
                "Its version could not be read: {error}"
            ),
        ),
        None => {}
    }
    match &m.history {
        Some(Ok(count)) => add(
            "history",
            tr!("Historial de comandos", "History of commands"),
            Good,
            trf!(
                "{count} comandos recordados.",
                "{count} commands remembered."
            ),
        ),
        Some(Err(error)) => add(
            "history",
            tr!("Historial de comandos", "History of commands"),
            Warn,
            trf!("No se puede leer: {error}", "It cannot be read: {error}"),
        ),
        None => add(
            "history",
            tr!("Historial de comandos", "History of commands"),
            Warn,
            tr!("No hay carpeta de datos.", "There is no folder for data.").into(),
        ),
    }
    match &m.session {
        Some(Ok(true)) => add(
            "session",
            tr!("Última sesión", "Last session"),
            Good,
            tr!("Se puede leer.", "It can be read.").into(),
        ),
        Some(Ok(false)) => add(
            "session",
            tr!("Última sesión", "Last session"),
            Good,
            tr!("Aún no hay una guardada.", "None is saved yet.").into(),
        ),
        Some(Err(error)) => add(
            "session",
            tr!("Última sesión", "Last session"),
            Warn,
            trf!(
                "No se puede leer: {error}. Al abrir se empieza sin ella.",
                "It cannot be read: {error}. The app starts without it."
            ),
        ),
        None => {}
    }
    match (&m.updates_on, &m.last_update) {
        (false, _) => add(
            "updates",
            tr!("Actualizaciones", "Updates"),
            Good,
            tr!(
                "Desactivadas en la configuración.",
                "Turned off in the settings."
            )
            .into(),
        ),
        (true, None) => add(
            "updates",
            tr!("Actualizaciones", "Updates"),
            Good,
            tr!(
                "Aún no se han buscado: se buscan 20 s después de abrir.",
                "Not looked for yet: they are looked for 20 s after opening."
            )
            .into(),
        ),
        (true, Some(Ok(()))) => add(
            "updates",
            tr!("Actualizaciones", "Updates"),
            Good,
            tr!("La última búsqueda funcionó.", "The last search worked.").into(),
        ),
        (true, Some(Err(error))) => add(
            "updates",
            tr!("Actualizaciones", "Updates"),
            Warn,
            trf!(
                "La última búsqueda falló: {error}",
                "The last search failed: {error}"
            ),
        ),
    }
    match m.startup_ms {
        Some(ms) if ms > SLOW_START_MS => add(
            "startup",
            tr!("Arranque", "Start-up"),
            Warn,
            trf!(
                "{ms} ms: más lento de lo normal.",
                "{ms} ms: slower than normal."
            ),
        ),
        Some(ms) => add(
            "startup",
            tr!("Arranque", "Start-up"),
            Good,
            format!("{ms} ms."),
        ),
        None => {}
    }
    checks
}

#[cfg(test)]
mod tests {
    use super::*;

    fn healthy() -> Measured {
        Measured {
            config: Some(Ok(())),
            config_dir: Some(Ok(())),
            data_dir: Some(Ok(())),
            shells: vec!["PowerShell".into(), "Git Bash".into()],
            default_shell: Some(("pwsh".into(), true)),
            prompt_marks: true,
            webview: Some(Ok("131.0.2903.70".into())),
            history: Some(Ok(12)),
            session: Some(Ok(true)),
            updates_on: true,
            last_update: Some(Ok(())),
            startup_ms: Some(1200),
        }
    }

    #[test]
    fn a_healthy_app_passes_every_check() {
        let checks = judge(&healthy());
        assert_eq!(checks.len(), 11);
        assert!(
            checks.iter().all(|check| check.verdict == Verdict::Ok),
            "{checks:?}"
        );
    }

    #[test]
    fn each_problem_says_what_is_wrong() {
        let checks = judge(&Measured {
            config: Some(Err("línea 3: falta un \"".into())),
            data_dir: Some(Err("Access is denied.".into())),
            shells: vec![],
            default_shell: Some(("nu".into(), false)),
            prompt_marks: false,
            startup_ms: Some(SLOW_START_MS + 1),
            last_update: Some(Err("sin red".into())),
            ..healthy()
        });
        let verdict = |id: &str| checks.iter().find(|check| check.id == id).unwrap();
        assert_eq!(verdict("config").verdict, Verdict::Error);
        assert!(verdict("config").detail.contains("línea 3"));
        assert_eq!(verdict("data_dir").verdict, Verdict::Error);
        assert_eq!(verdict("shells").verdict, Verdict::Error);
        assert_eq!(verdict("default_shell").verdict, Verdict::Warn);
        assert!(verdict("default_shell").detail.contains("«nu»"));
        assert_eq!(verdict("prompt_marks").verdict, Verdict::Warn);
        assert_eq!(verdict("startup").verdict, Verdict::Warn);
        assert_eq!(verdict("updates").verdict, Verdict::Warn);
    }

    #[test]
    fn checks_go_to_the_window_with_lowercase_verdicts() {
        let json = serde_json::to_string(&judge(&healthy())[0]).unwrap();
        assert!(json.contains("\"verdict\":\"ok\""), "{json}");
    }
}
