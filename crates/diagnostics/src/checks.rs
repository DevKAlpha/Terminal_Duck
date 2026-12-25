//! «Comprobar ahora»: what the app measured about itself, judged and said
//! in words the user reads.

use serde::Serialize;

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
            "Configuración",
            Good,
            "config.toml se lee bien.".into(),
        ),
        Some(Err(error)) => add(
            "config",
            "Configuración",
            Error,
            format!("config.toml tiene un error: {error}. Se usa la última configuración buena."),
        ),
        None => add(
            "config",
            "Configuración",
            Warn,
            "No hay carpeta para la configuración: se usan los valores de fábrica.".into(),
        ),
    }
    for (id, label, folder) in [
        ("config_dir", "Carpeta de la configuración", &m.config_dir),
        ("data_dir", "Carpeta de los datos", &m.data_dir),
    ] {
        match folder {
            Some(Ok(())) => add(id, label, Good, "Se puede escribir en ella.".into()),
            Some(Err(error)) => add(
                id,
                label,
                Error,
                format!("No se puede escribir en ella: {error}"),
            ),
            None => add(id, label, Warn, "No se encontró la carpeta.".into()),
        }
    }
    if m.shells.is_empty() {
        add(
            "shells",
            "Shells",
            Error,
            "No se encontró ningún shell.".into(),
        );
    } else {
        add("shells", "Shells", Good, m.shells.join(", "));
    }
    match &m.default_shell {
        Some((id, true)) => add("default_shell", "Shell por defecto", Good, id.clone()),
        Some((id, false)) => add(
            "default_shell",
            "Shell por defecto",
            Warn,
            format!("«{id}» no está en este equipo: se abre el primero que se encontró."),
        ),
        None => add(
            "default_shell",
            "Shell por defecto",
            Good,
            match m.shells.first() {
                Some(first) => format!("El primero que se encontró: {first}."),
                None => "Ninguno.".into(),
            },
        ),
    }
    if m.prompt_marks {
        add(
            "prompt_marks",
            "Marcas del prompt",
            Good,
            "Instaladas: las sugerencias y la edición del comando funcionan.".into(),
        );
    } else {
        add(
            "prompt_marks",
            "Marcas del prompt",
            Warn,
            "No se pudieron instalar: algunos shells se abren sin sugerencias.".into(),
        );
    }
    match &m.webview {
        Some(Ok(version)) => add("webview", "WebView2", Good, version.clone()),
        Some(Err(error)) => add(
            "webview",
            "WebView2",
            Error,
            format!("No se pudo leer su versión: {error}"),
        ),
        None => {}
    }
    match &m.history {
        Some(Ok(count)) => add(
            "history",
            "Historial de comandos",
            Good,
            format!("{count} comandos recordados."),
        ),
        Some(Err(error)) => add(
            "history",
            "Historial de comandos",
            Warn,
            format!("No se puede leer: {error}"),
        ),
        None => add(
            "history",
            "Historial de comandos",
            Warn,
            "No hay carpeta de datos.".into(),
        ),
    }
    match &m.session {
        Some(Ok(true)) => add("session", "Última sesión", Good, "Se puede leer.".into()),
        Some(Ok(false)) => add(
            "session",
            "Última sesión",
            Good,
            "Aún no hay una guardada.".into(),
        ),
        Some(Err(error)) => add(
            "session",
            "Última sesión",
            Warn,
            format!("No se puede leer: {error}. Al abrir se empieza sin ella."),
        ),
        None => {}
    }
    match (&m.updates_on, &m.last_update) {
        (false, _) => add(
            "updates",
            "Actualizaciones",
            Good,
            "Desactivadas en la configuración.".into(),
        ),
        (true, None) => add(
            "updates",
            "Actualizaciones",
            Good,
            "Aún no se han buscado: se buscan 20 s después de abrir.".into(),
        ),
        (true, Some(Ok(()))) => add(
            "updates",
            "Actualizaciones",
            Good,
            "La última búsqueda funcionó.".into(),
        ),
        (true, Some(Err(error))) => add(
            "updates",
            "Actualizaciones",
            Warn,
            format!("La última búsqueda falló: {error}"),
        ),
    }
    match m.startup_ms {
        Some(ms) if ms > SLOW_START_MS => add(
            "startup",
            "Arranque",
            Warn,
            format!("{ms} ms: más lento de lo normal."),
        ),
        Some(ms) => add("startup", "Arranque", Good, format!("{ms} ms.")),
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
