//! The log and the history of faults of the app (see `term-diagnostics`),
//! and what the window asks of them: the list of faults, «Comprobar ahora»
//! and the report the user may share.
//!
//! An installed build has no console: without this, every error the app
//! meets is lost. Each one is written to `data/logs` on this machine, and
//! nothing leaves it unless the user copies the report and sends it.

use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, Instant};
use term_lang::{tr, trf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_opener::OpenerExt;
use term_config::{Config, Session};
use term_diagnostics::checks::{SLOW_SPAWN_MS, SLOW_START_MS};
use term_diagnostics::{About, Check, Fault, Level, Measured, Recorder};
use term_history::History;

use crate::state::AppState;

/// Event sent to the window with each warning or error, and how many errors
/// the user has not looked at.
const DIAG_FAULT: &str = "diag-fault";
/// The areas the window may write to: its own errors, the commands that
/// failed it and what was slow.
const WINDOW_AREAS: [&str; 3] = ["ui", "ipc", "perf"];
/// Events the window may write in a minute: a loop of errors must not fill
/// the disk.
const WINDOW_EVENTS_PER_MINUTE: u32 = 20;
/// A shell that ends with an error this soon after it opened did not start
/// well.
const EARLY_EXIT: Duration = Duration::from_secs(5);

struct Diagnostics {
    recorder: Recorder,
    started: Instant,
    startup_ms: Mutex<Option<u64>>,
    app: OnceLock<AppHandle>,
    /// When the window's minute began, and its events in it.
    window_budget: Mutex<(Instant, u32)>,
    /// How the last look for a new version went.
    last_update: Mutex<Option<Result<(), String>>>,
    /// The terminals open, by session id: when they opened and their shell.
    opened: Mutex<HashMap<u32, (Instant, String)>>,
    /// The app is closing: shells that end now were closed with it.
    exiting: std::sync::atomic::AtomicBool,
}

static DIAGNOSTICS: OnceLock<Diagnostics> = OnceLock::new();

/// Opens the log and the history, and writes what a panic leaves. Called
/// first, before anything that can fail is read.
pub fn init() {
    let started = Instant::now();
    let folder = term_config::data_dir().map(|data| data.join("logs"));
    let recorder = Recorder::open(
        folder,
        dirs::home_dir().as_deref(),
        env!("CARGO_PKG_VERSION"),
    );
    let diagnostics = Diagnostics {
        recorder,
        started,
        startup_ms: Mutex::default(),
        app: OnceLock::new(),
        window_budget: Mutex::new((Instant::now(), 0)),
        last_update: Mutex::default(),
        opened: Mutex::default(),
        exiting: std::sync::atomic::AtomicBool::new(false),
    };
    if DIAGNOSTICS.set(diagnostics).is_err() {
        return;
    }

    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        if let Some(diagnostics) = DIAGNOSTICS.get() {
            diagnostics.recorder.record_panic(&panic_message(info));
        }
        default_hook(info);
    }));

    info(
        "app",
        "started",
        trf!(
            "Terminal_Duck {} en {} · {}",
            "Terminal_Duck {} on {} · {}",
            env!("CARGO_PKG_VERSION"),
            os_name(),
            std::env::consts::ARCH
        ),
    );
}

/// Once the app exists: events can reach the window, and the level of the
/// log is the configured one.
pub fn attach(app: &AppHandle, config: &Config) {
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        let _ = diagnostics.app.set(app.clone());
        set_level(config);
    }
}

/// The level of the log, from the configuration as it is now.
pub fn set_level(config: &Config) {
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        diagnostics
            .recorder
            .set_level(Level::parse(&config.log.level));
    }
}

pub fn error(area: &str, code: &str, message: impl std::fmt::Display) {
    record(Level::Error, area, code, &message.to_string());
}

pub fn warn(area: &str, code: &str, message: impl std::fmt::Display) {
    record(Level::Warn, area, code, &message.to_string());
}

pub fn info(area: &str, code: &str, message: impl std::fmt::Display) {
    record(Level::Info, area, code, &message.to_string());
}

fn record(level: Level, area: &str, code: &str, message: &str) {
    let Some(diagnostics) = DIAGNOSTICS.get() else {
        return;
    };
    // While developing, the console still shows it, as clean as the log.
    #[cfg(debug_assertions)]
    eprintln!(
        "{} {area}/{code}: {}",
        level.label(),
        diagnostics.recorder.redactor().clean(message)
    );
    let Some(fault) = diagnostics.recorder.record(level, area, code, message) else {
        return;
    };
    if let Some(app) = diagnostics.app.get() {
        let unseen = diagnostics.recorder.unseen();
        let _ = app.emit(DIAG_FAULT, FaultNews { fault, unseen });
    }
}

/// What the window is told about a new fault.
#[derive(Clone, Serialize)]
struct FaultNews {
    fault: Fault,
    unseen: usize,
}

/// A panic as one line: what, where and in which thread.
fn panic_message(info: &std::panic::PanicHookInfo<'_>) -> String {
    let payload = info.payload();
    let what = payload
        .downcast_ref::<&str>()
        .map(|text| (*text).to_owned())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| tr!("sin mensaje", "no message").to_owned());
    let place = info
        .location()
        .map(|place| format!("{}:{}", place.file(), place.line()))
        .unwrap_or_else(|| tr!("lugar desconocido", "unknown place").to_owned());
    let thread = std::thread::current();
    trf!(
        "{what} (en {place}, hilo {})",
        "{what} (at {place}, thread {})",
        thread.name().unwrap_or(tr!("sin nombre", "no name"))
    )
}

// ---- What the rest of the app tells it ----

/// How the last look for a new version went. A failed look (no network)
/// is not a fault: it is written to the log and shown by the check.
pub fn update_looked(result: Result<(), String>) {
    if let Err(error) = &result {
        info("update", "check_failed", error);
    }
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        *lock(&diagnostics.last_update) = Some(result);
    }
}

/// A terminal is opening with `shell`.
pub fn terminal_opening(id: u32, shell: &str) {
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        lock(&diagnostics.opened).insert(id, (Instant::now(), shell.to_owned()));
    }
}

/// The terminal opened (or failed to) after `took`.
pub fn terminal_opened(id: u32, shell: &str, took: Duration, failure: Option<&str>) {
    let ms = took.as_millis();
    if let Some(reason) = failure {
        terminal_closing(id);
        error(
            "pty",
            "spawn_failed",
            trf!(
                "{shell} no se pudo abrir: {reason}",
                "{shell} could not open: {reason}"
            ),
        );
    } else if ms > u128::from(SLOW_SPAWN_MS) {
        warn(
            "perf",
            "slow_spawn",
            trf!(
                "{shell} tardó {ms} ms en abrirse.",
                "{shell} took {ms} ms to open."
            ),
        );
    }
}

/// The user closes the terminal: how its shell ends is not a fault.
pub fn terminal_closing(id: u32) {
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        lock(&diagnostics.opened).remove(&id);
    }
}

/// The shell of terminal `id` ended by itself with `code`.
pub fn terminal_exited(id: u32, code: Option<u32>) {
    let Some(diagnostics) = DIAGNOSTICS.get() else {
        return;
    };
    let Some((opened, shell)) = lock(&diagnostics.opened).remove(&id) else {
        return;
    };
    if diagnostics
        .exiting
        .load(std::sync::atomic::Ordering::Relaxed)
    {
        return;
    }
    let lived = opened.elapsed();
    match code {
        Some(code) if code != 0 && lived < EARLY_EXIT => error(
            "pty",
            "exited_early",
            trf!(
                "{shell} se cerró con el código {code} a los {} ms de abrirse.",
                "{shell} closed with code {code} {} ms after opening.",
                lived.as_millis()
            ),
        ),
        Some(code) if code != 0 => info(
            "pty",
            "exited",
            trf!(
                "{shell} terminó con el código {code}.",
                "{shell} ended with code {code}."
            ),
        ),
        _ => {}
    }
}

/// The app is closing: the shells end with it.
pub fn exiting() {
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        diagnostics
            .exiting
            .store(true, std::sync::atomic::Ordering::Relaxed);
    }
}

// ---- What the window asks ----

/// Everything kept, for «Registro y fallos».
#[derive(Serialize)]
pub struct FaultList {
    /// The one seen last first.
    faults: Vec<Fault>,
    /// Errors the user has not looked at.
    unseen: usize,
    /// The time from start to the window drawn, once measured.
    startup_ms: Option<u64>,
    /// Whether the log is kept on disk (there is a data folder).
    kept: bool,
}

fn diagnostics() -> Result<&'static Diagnostics, String> {
    DIAGNOSTICS
        .get()
        .ok_or_else(|| tr!("el registro no está disponible", "the log is not available").to_owned())
}

/// Something the window met: an error of its own, a command that failed
/// it, something slow. Only its own areas, a short code, and at most
/// [`WINDOW_EVENTS_PER_MINUTE`] a minute; the message is cleaned here.
#[tauri::command]
pub fn diag_record(level: String, area: String, code: String, message: String) {
    let Ok(diagnostics) = diagnostics() else {
        return;
    };
    if !WINDOW_AREAS.contains(&area.as_str()) || !term_diagnostics::is_tag(&code) {
        return;
    }
    {
        let mut budget = lock(&diagnostics.window_budget);
        if budget.0.elapsed() > Duration::from_secs(60) {
            *budget = (Instant::now(), 0);
        }
        if budget.1 >= WINDOW_EVENTS_PER_MINUTE {
            return;
        }
        budget.1 += 1;
    }
    let message: String = message.chars().take(4000).collect();
    record(Level::parse(&level), &area, &code, &message);
}

/// The window is drawn: the start is measured once, from the first line of
/// `main`.
#[tauri::command]
pub fn diag_ready() -> Option<u64> {
    let diagnostics = DIAGNOSTICS.get()?;
    let mut startup = lock(&diagnostics.startup_ms);
    if startup.is_none() {
        let ms = u64::try_from(diagnostics.started.elapsed().as_millis()).unwrap_or(u64::MAX);
        *startup = Some(ms);
        drop(startup);
        if ms > SLOW_START_MS {
            warn(
                "perf",
                "slow_start",
                trf!(
                    "La ventana tardó {ms} ms en abrirse.",
                    "The window took {ms} ms to open."
                ),
            );
        } else {
            info(
                "perf",
                "startup",
                trf!(
                    "La ventana se abrió en {ms} ms.",
                    "The window opened in {ms} ms."
                ),
            );
        }
        return Some(ms);
    }
    *startup
}

#[tauri::command]
pub fn diag_faults() -> Result<FaultList, String> {
    let diagnostics = diagnostics()?;
    Ok(FaultList {
        faults: diagnostics.recorder.faults(),
        unseen: diagnostics.recorder.unseen(),
        startup_ms: *lock(&diagnostics.startup_ms),
        kept: diagnostics.recorder.folder().is_some(),
    })
}

/// The user looked at the faults.
#[tauri::command]
pub fn diag_seen() {
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        diagnostics.recorder.mark_seen();
    }
}

/// Forgets every fault and empties the log.
#[tauri::command]
pub fn diag_clear() {
    if let Some(diagnostics) = DIAGNOSTICS.get() {
        diagnostics.recorder.clear();
        info(
            "app",
            "cleared",
            tr!(
                "El usuario borró el registro y el historial.",
                "The user cleared the log and the history."
            ),
        );
    }
}

/// «Comprobar ahora».
#[tauri::command]
pub async fn diag_check(state: State<'_, AppState>) -> Result<Vec<Check>, String> {
    let diagnostics = diagnostics()?;
    let checks = term_diagnostics::judge(&measure(&state, diagnostics));
    let failed: Vec<&str> = checks
        .iter()
        .filter(|check| check.verdict != term_diagnostics::Verdict::Ok)
        .map(|check| check.id)
        .collect();
    info(
        "check",
        "done",
        if failed.is_empty() {
            tr!("Comprobación: todo bien.", "Check: all good.").to_owned()
        } else {
            trf!(
                "Comprobación con avisos: {}.",
                "Check with warnings: {}.",
                failed.join(", ")
            )
        },
    );
    Ok(checks)
}

/// The report the user may share, clean of keys and of their name.
#[tauri::command]
pub async fn diag_report(state: State<'_, AppState>) -> Result<String, String> {
    let diagnostics = diagnostics()?;
    let checks = term_diagnostics::judge(&measure(&state, diagnostics));
    let recorder = &diagnostics.recorder;
    Ok(term_diagnostics::report(
        &about(&state, diagnostics),
        &checks,
        &recorder.faults(),
        &recorder.tail(term_diagnostics::report::REPORT_LINES),
        recorder.redactor(),
        term_diagnostics::now_ms(),
    ))
}

/// Which fault an issue is about, as the list gave it.
#[derive(Deserialize)]
pub struct FaultKey {
    area: String,
    code: String,
    first_seen: u64,
}

/// Opens a new issue of Terminal_Duck in the browser, with a summary of
/// `fault` (or of the app) filled in. The window copies the report first:
/// the user pastes it, reads it and sends the issue themselves.
#[tauri::command]
pub async fn diag_issue(
    app: AppHandle,
    state: State<'_, AppState>,
    fault: Option<FaultKey>,
) -> Result<(), String> {
    let diagnostics = diagnostics()?;
    let faults = diagnostics.recorder.faults();
    let chosen = fault.and_then(|key| {
        faults.iter().find(|fault| {
            fault.area == key.area && fault.code == key.code && fault.first_seen == key.first_seen
        })
    });
    let url = term_diagnostics::issue_url(
        &about(&state, diagnostics),
        chosen,
        diagnostics.recorder.redactor(),
    );
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|error| error.to_string())
}

/// Shows the log in the file manager.
#[tauri::command]
pub fn diag_reveal(app: AppHandle) -> Result<(), String> {
    let folder = diagnostics()?.recorder.folder().ok_or(tr!(
        "no hay carpeta para el registro",
        "there is no folder for the log"
    ))?;
    let log = folder.join(term_diagnostics::log::FILE_NAME);
    let opener = app.opener();
    if log.exists() {
        opener.reveal_item_in_dir(&log)
    } else {
        opener.open_path(folder.to_string_lossy(), None::<&str>)
    }
    .map_err(|error| error.to_string())
}

// ---- Measures ----

fn measure(state: &AppState, diagnostics: &Diagnostics) -> Measured {
    let config = state.config();
    Measured {
        config: state.config_path().map(|path| {
            std::fs::read_to_string(path)
                .map_err(|error| error.to_string())
                .and_then(|text| {
                    Config::parse(&text)
                        .map(|_| ())
                        .map_err(|error| error.to_string())
                })
        }),
        config_dir: term_config::config_dir().map(|folder| writable(&folder)),
        data_dir: term_config::data_dir().map(|folder| writable(&folder)),
        shells: state
            .shells
            .iter()
            .map(|shell| shell.name.clone())
            .collect(),
        default_shell: config
            .default_shell
            .as_ref()
            .map(|id| (id.clone(), state.shells.iter().any(|shell| &shell.id == id))),
        prompt_marks: state.shell_support.as_deref().is_some_and(Path::is_dir),
        webview: Some(tauri::webview_version().map_err(|error| error.to_string())),
        history: term_history::history_path().map(|path| {
            if path.exists() {
                History::load(&path)
                    .map(|history| history.entries().len())
                    .map_err(|error| error.to_string())
            } else {
                Ok(0)
            }
        }),
        session: term_config::session_path().map(|path| {
            Session::load(&path)
                .map(|session| session.is_some())
                .map_err(|error| error.to_string())
        }),
        updates_on: config.updates.check,
        last_update: lock(&diagnostics.last_update).clone(),
        startup_ms: *lock(&diagnostics.startup_ms),
    }
}

/// Whether a file can be written in `folder`: one is written and deleted.
fn writable(folder: &Path) -> Result<(), String> {
    if !folder.is_dir() {
        return Err(tr!("no existe", "does not exist").to_owned());
    }
    let probe = folder.join(".comprobacion-terminal-duck");
    std::fs::write(&probe, b"ok").map_err(|error| error.to_string())?;
    let _ = std::fs::remove_file(&probe);
    Ok(())
}

fn about(state: &AppState, diagnostics: &Diagnostics) -> About {
    About {
        version: env!("CARGO_PKG_VERSION").to_owned(),
        os: os_name(),
        arch: std::env::consts::ARCH.to_owned(),
        webview: tauri::webview_version().ok(),
        shells: state
            .shells
            .iter()
            .map(|shell| shell.name.clone())
            .collect(),
        startup_ms: *lock(&diagnostics.startup_ms),
    }
}

/// The system and its version, as Windows itself says it: «Windows 11
/// (25H2, build 26200.7462)».
#[cfg(windows)]
fn os_name() -> String {
    use windows::core::HSTRING;
    use windows::Win32::System::Registry::{
        RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_DWORD, RRF_RT_REG_SZ,
    };
    const KEY: &str = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
    let key = HSTRING::from(KEY);
    let text = |name: &str| -> Option<String> {
        let mut buffer = [0u16; 128];
        let mut size = u32::try_from(std::mem::size_of_val(&buffer)).ok()?;
        // SAFETY: the buffer and its size in bytes live for the call.
        unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &key,
                &HSTRING::from(name),
                RRF_RT_REG_SZ,
                None,
                Some(buffer.as_mut_ptr().cast()),
                Some(&mut size),
            )
        }
        .ok()
        .ok()?;
        let length = (size as usize / 2).saturating_sub(1).min(buffer.len());
        Some(String::from_utf16_lossy(&buffer[..length]))
    };
    let number = |name: &str| -> Option<u32> {
        let mut value = 0u32;
        let mut size = 4u32;
        // SAFETY: `value` and its size in bytes live for the call.
        unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &key,
                &HSTRING::from(name),
                RRF_RT_REG_DWORD,
                None,
                Some(std::ptr::from_mut(&mut value).cast()),
                Some(&mut size),
            )
        }
        .ok()
        .ok()?;
        Some(value)
    };
    let Some(build) = text("CurrentBuild") else {
        return "Windows".to_owned();
    };
    // Windows 11 still calls itself Windows 10 in the registry.
    let name = if build.parse::<u32>().unwrap_or(0) >= 22_000 {
        "Windows 11"
    } else {
        "Windows 10"
    };
    let build = match number("UBR") {
        Some(update) => format!("{build}.{update}"),
        None => build,
    };
    match text("DisplayVersion") {
        Some(release) => format!("{name} ({release}, build {build})"),
        None => format!("{name} (build {build})"),
    }
}

#[cfg(not(windows))]
fn os_name() -> String {
    std::env::consts::OS.to_owned()
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
