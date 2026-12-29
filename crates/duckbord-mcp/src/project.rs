//! The board of the project someone works in. The person links them in
//! Terminal_Duck, which keeps it with its projects; it works in any terminal,
//! because what counts is the folder.

use std::path::{Component, Path};

use serde::Deserialize;

use crate::paths;

/// The board linked to a project.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Link {
    /// Its id: a name can change.
    pub board: String,
    /// It is on DuckBord in the browser, not on the app.
    #[serde(default)]
    pub web: bool,
    /// The person wants it up to date while an agent works in the project.
    #[serde(default)]
    pub track: bool,
}

#[derive(Deserialize)]
struct Workspace {
    #[serde(default)]
    projects: Vec<Project>,
}

#[derive(Deserialize)]
struct Project {
    path: String,
    #[serde(default)]
    duckbord: Option<Link>,
}

/// The board of the project this program was started in.
pub fn link() -> Option<Link> {
    link_in(&workspace()?, &std::env::current_dir().ok()?)
}

/// What Terminal_Duck keeps about the projects of the person.
fn workspace() -> Option<String> {
    std::fs::read_to_string(paths::terminal_duck()?.join("workspace.json")).ok()
}

/// Tells the folders that are projects in Terminal_Duck. They may have no
/// repository, and no other sign that they are one.
pub fn known() -> impl Fn(&Path) -> bool {
    known_in(&workspace().unwrap_or_default())
}

fn known_in(workspace: &str) -> impl Fn(&Path) -> bool {
    let folders: Vec<_> = serde_json::from_str::<Workspace>(workspace)
        .map(|workspace| workspace.projects)
        .unwrap_or_default()
        .iter()
        .map(|project| parts(Path::new(&project.path)))
        .filter(|folder| !folder.is_empty())
        .collect();
    move |path| folders.contains(&parts(path))
}

/// The link of the closest project around `current`. A project without one
/// inside another that has it has none: the person did not link it.
fn link_in(workspace: &str, current: &Path) -> Option<Link> {
    let workspace: Workspace = serde_json::from_str(workspace).ok()?;
    let current = parts(current);
    let project = workspace
        .projects
        .into_iter()
        .filter(|project| {
            let folder = parts(Path::new(&project.path));
            !folder.is_empty() && current.starts_with(&folder)
        })
        .max_by_key(|project| parts(Path::new(&project.path)).len())?;
    project
        .duckbord
        .filter(|link| !link.board.is_empty() && link.board.len() <= 100)
}

/// The parts of a path, to compare. Windows does not tell cases apart.
fn parts(path: &Path) -> Vec<String> {
    path.components()
        .filter(|part| !matches!(part, Component::CurDir))
        .map(|part| {
            let part = part.as_os_str().to_string_lossy();
            if cfg!(windows) {
                part.trim_start_matches(r"\\?\").to_lowercase()
            } else {
                part.into_owned()
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_board_of_the_closest_project() {
        let root = if cfg!(windows) { r"C:\work" } else { "/work" };
        let at = |rest: &str| Path::new(root).join(rest);
        let text = serde_json::json!({ "projects": [
            { "id": "1", "path": root, "duckbord": { "board": "all" } },
            { "id": "2", "path": at("web"), "duckbord": { "board": "b", "web": true }, "sets": [] },
            { "id": "3", "path": at("plain") },
        ]})
        .to_string();
        let board = |path: &Path| link_in(&text, path).map(|link| (link.board, link.web));
        assert_eq!(board(&at("web").join("src")), Some(("b".into(), true)));
        assert_eq!(board(&at("website")), Some(("all".into(), false)));
        assert_eq!(board(&at("plain")), None);
        assert_eq!(board(at("").parent().unwrap()), None);
        if cfg!(windows) {
            assert_eq!(board(Path::new(r"c:\WORK\Web")), Some(("b".into(), true)));
        }
        assert!(!link_in(&text, &at("web")).unwrap().track);
        let track = text.replace(r#""web":true"#, r#""web":true,"track":true"#);
        assert!(link_in(&track, &at("web")).unwrap().track);
        assert!(!link_in(&track, &at("")).unwrap().track);
        let known = known_in(&text);
        assert!(known(&at("web")) && known(&at("plain")));
        assert!(!known(&at("web").join("src")) && !known(&at("website")));
        assert!(!known_in("not json")(root.as_ref()));
        assert_eq!(link_in("not json", root.as_ref()), None);
        assert_eq!(link_in("{}", root.as_ref()), None);
    }
}
