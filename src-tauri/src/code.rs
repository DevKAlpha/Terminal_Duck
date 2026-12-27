//! The code tab of the side panel: the files that change in the folder of
//! the terminal in front, as its agent writes them.
//!
//! The UI never names a file: it gets an id for each file that changed and
//! reads by that id, so it can only read what changed in that folder.

use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use term_lang::tr;

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::state::{AppState, Whereabouts};

/// Event sent to the UI for each file that changed.
const CODE_CHANGED: &str = "code-changed";
/// Larger files are not code anyone reads in a side panel.
const MAX_FILE: u64 = 512 * 1024;
/// Folders full of what tools make, not what agents write.
const IGNORED: [&str; 18] = [
    ".git",
    "node_modules",
    "target",
    "dist",
    "build",
    "out",
    ".next",
    ".nuxt",
    ".svelte-kit",
    "__pycache__",
    ".venv",
    "venv",
    ".cache",
    ".gradle",
    "obj",
    "AppData",
    ".cargo",
    ".rustup",
];

/// A file that changed, as the UI sees it.
#[derive(Debug, Clone, Serialize)]
struct Changed {
    id: u32,
    /// Its path inside the folder, to show.
    path: String,
    removed: bool,
}

#[derive(Default)]
struct Files {
    paths: HashMap<u32, PathBuf>,
    ids: HashMap<PathBuf, u32>,
}

impl Files {
    fn id_of(&mut self, path: &Path) -> u32 {
        if let Some(id) = self.ids.get(path) {
            return *id;
        }
        let id = self.paths.len() as u32 + 1;
        self.paths.insert(id, path.to_path_buf());
        self.ids.insert(path.to_path_buf(), id);
        id
    }
}

struct Watching {
    root: PathBuf,
    /// Held only to keep the watch alive.
    _watcher: RecommendedWatcher,
}

/// The folder watched, and the files seen change. Managed by Tauri.
#[derive(Default)]
pub struct CodeWatch {
    watching: Mutex<Option<Watching>>,
    files: Arc<Mutex<Files>>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether `path`, inside `root`, is in a folder of tools' output.
fn ignored(root: &Path, path: &Path) -> bool {
    let Ok(inside) = path.strip_prefix(root) else {
        return true;
    };
    inside.components().any(|part| match part {
        Component::Normal(name) => IGNORED
            .iter()
            .any(|ignored| name.eq_ignore_ascii_case(ignored)),
        _ => true,
    })
}

/// Watches the folder terminal `id` is in. Says which folder, or `None`
/// when it is not one of this machine.
#[tauri::command(async)]
pub fn code_watch(
    app: AppHandle,
    state: State<'_, AppState>,
    id: u32,
) -> Result<Option<String>, String> {
    let watch = app.state::<CodeWatch>();
    let Some(Whereabouts::Local(folder)) = state.places.get(id) else {
        *lock(&watch.watching) = None;
        return Ok(None);
    };
    let label = term_context::short_label(&folder, dirs::home_dir().as_deref());
    if lock(&watch.watching)
        .as_ref()
        .is_some_and(|watching| watching.root == folder)
    {
        return Ok(Some(label));
    }

    let root = folder.clone();
    let files = watch.files.clone();
    let handle = app.clone();
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        let Ok(event) = event else {
            return;
        };
        let removed = matches!(event.kind, EventKind::Remove(_));
        if !removed && !matches!(event.kind, EventKind::Create(_) | EventKind::Modify(_)) {
            return;
        }
        for path in event.paths {
            if ignored(&root, &path) || (!removed && !path.is_file()) {
                continue;
            }
            let id = lock(&files).id_of(&path);
            let shown = path
                .strip_prefix(&root)
                .unwrap_or(&path)
                .to_string_lossy()
                .replace('\\', "/");
            let _ = handle.emit(
                CODE_CHANGED,
                Changed {
                    id,
                    path: shown,
                    removed,
                },
            );
        }
    })
    .map_err(|error| error.to_string())?;
    watcher
        .watch(&folder, RecursiveMode::Recursive)
        .map_err(|error| error.to_string())?;
    *lock(&watch.watching) = Some(Watching {
        root: folder,
        _watcher: watcher,
    });
    Ok(Some(label))
}

/// Stops watching: the panel is closed.
#[tauri::command]
pub fn code_unwatch(watch: State<'_, CodeWatch>) {
    *lock(&watch.watching) = None;
}

/// The text of file `id`, one of those that changed.
#[tauri::command(async)]
pub fn code_read(watch: State<'_, CodeWatch>, id: u32) -> Result<String, String> {
    let path = lock(&watch.files)
        .paths
        .get(&id)
        .cloned()
        .ok_or_else(|| "unknown file".to_owned())?;
    let size = std::fs::metadata(&path)
        .map_err(|error| error.to_string())?
        .len();
    if size > MAX_FILE {
        return Err(tr!(
            "el archivo es demasiado grande para mostrarlo",
            "the file is too big to show"
        )
        .to_owned());
    }
    let bytes = std::fs::read(&path).map_err(|error| error.to_string())?;
    if bytes.iter().take(8000).any(|byte| *byte == 0) {
        return Err(tr!("no es un archivo de texto", "not a text file").to_owned());
    }
    String::from_utf8(bytes)
        .map_err(|_| tr!("no es un archivo de texto", "not a text file").to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tools_output_is_ignored() {
        let root = Path::new("/p");
        assert!(!ignored(root, Path::new("/p/src/main.rs")));
        assert!(!ignored(root, Path::new("/p/.github/workflows/ci.yml")));
        assert!(ignored(root, Path::new("/p/node_modules/x/index.js")));
        assert!(ignored(root, Path::new("/p/target/debug/a")));
        assert!(ignored(root, Path::new("/p/.git/index")));
        assert!(ignored(root, Path::new("/p/sub/Node_Modules/y.js")));
        assert!(ignored(root, Path::new("/elsewhere/a.rs")));
    }

    #[test]
    fn a_file_keeps_its_id() {
        let mut files = Files::default();
        let a = files.id_of(Path::new("/p/a.rs"));
        let b = files.id_of(Path::new("/p/b.rs"));
        assert_ne!(a, b);
        assert_eq!(files.id_of(Path::new("/p/a.rs")), a);
    }
}
