//! Where things are on this computer.

use std::env;
use std::path::{Path, PathBuf};

use crate::project;

/// A path that a test sets. Released programs do not read it: nobody can
/// point them at another DuckBord by changing their environment.
pub fn for_tests(name: &str) -> Option<PathBuf> {
    if cfg!(debug_assertions) {
        env::var_os(name).map(PathBuf::from)
    } else {
        None
    }
}

/// Whether this is a trial build (see the feature `qa` in Cargo.toml).
pub const QA: bool = cfg!(feature = "qa");

/// The person's own folder.
pub fn home() -> Option<PathBuf> {
    env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
}

/// The data folder of the DuckBord app, which only the person can open.
pub fn duckbord() -> Option<PathBuf> {
    let name = if QA { "DuckBord QA" } else { "DuckBord" };
    for_tests("DUCKBORD_DATA").or_else(|| Some(config()?.join(name)))
}

/// Where Terminal_Duck keeps the projects of the person.
pub fn terminal_duck() -> Option<PathBuf> {
    for_tests("DUCKBORD_TERMINAL").or_else(|| Some(config()?.join("terminal")))
}

/// Where the programs of the person keep their data.
fn config() -> Option<PathBuf> {
    let base = if cfg!(windows) {
        env::var_os("APPDATA").map(PathBuf::from)
    } else if cfg!(target_os = "macos") {
        home().map(|home| home.join("Library/Application Support"))
    } else {
        env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .or_else(|| home().map(|home| home.join(".config")))
    };
    base.filter(|path| path.is_absolute())
}

/// The folder of the project the program was started in: the closest one that
/// is a project in Terminal_Duck, has a repository or has DuckBord's own
/// folder, else the current folder. `None` where nobody keeps a project: the person's own folder, the root of a disk
/// or a folder of the system.
pub fn project() -> Option<PathBuf> {
    project_of(env::current_dir().ok()?, home(), project::known())
}

fn project_of(
    current: PathBuf,
    home: Option<PathBuf>,
    known: impl Fn(&Path) -> bool,
) -> Option<PathBuf> {
    let own = |path: &&Path| {
        path.parent().is_some() && home.as_deref() != Some(*path) && !is_system(path)
    };
    current
        .ancestors()
        .take_while(own)
        .find(|path| known(path) || path.join(".git").exists() || path.join(".duckbord").is_dir())
        .or_else(|| Some(current.as_path()).filter(own))
        .map(PathBuf::from)
}

fn is_system(path: &Path) -> bool {
    [
        "SystemRoot",
        "ProgramFiles",
        "ProgramFiles(x86)",
        "ProgramData",
    ]
    .iter()
    .filter_map(env::var_os)
    .any(|folder| path.starts_with(folder))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn the_project_is_the_closest_folder_with_a_repository() {
        let root = env::temp_dir().join(format!("duckbord-paths-{}", std::process::id()));
        let deep = root.join("home/work/src/deep");
        fs::create_dir_all(&deep).unwrap();
        fs::create_dir_all(root.join("home/work/.git")).unwrap();
        fs::create_dir_all(root.join("home/.git")).unwrap();
        fs::create_dir_all(root.join("home/notes")).unwrap();
        let home = Some(root.join("home"));
        let project = |path: PathBuf| project_of(path, home.clone(), |_| false);
        assert_eq!(project(deep), Some(root.join("home/work")));
        // The home folder may be a repository: it is still not a project.
        assert_eq!(
            project(root.join("home/notes")),
            Some(root.join("home/notes"))
        );
        assert_eq!(project(root.join("home")), None);
        // A project of Terminal_Duck needs no repository, not even inside one.
        let src = root.join("home/work/src");
        let known = |path: &Path| path == src || path == root.join("home");
        let inside = |path: &Path| project_of(path.into(), home.clone(), known);
        assert_eq!(inside(&src.join("deep")), Some(src.clone()));
        // Nor does calling the home folder a project make it one.
        assert_eq!(inside(&root.join("home")), None);
        assert_eq!(project(root.ancestors().last().unwrap().into()), None);
        fs::remove_dir_all(root).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn folders_of_the_system_are_not_projects() {
        let system = PathBuf::from(env::var_os("SystemRoot").unwrap()).join("System32");
        assert_eq!(project_of(system, None, |_| true), None);
    }
}
