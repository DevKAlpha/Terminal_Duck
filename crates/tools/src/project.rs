//! What the project a terminal is in calls for: `Cargo.toml` asks for Rust,
//! `package.json` for Node.js. Read from file names only, never contents.

use std::fs;
use std::path::Path;

use serde::Serialize;

use crate::catalogue::TOOLS;

/// A tool the project around a folder calls for, and the file that says so.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Need {
    /// Id of the tool, as in [`crate::ToolStatus::id`].
    pub tool: &'static str,
    /// The name of the file that calls for it, as it is on disk.
    pub because: String,
}

/// How many folders up from a terminal's folder the root of its repository
/// is looked for.
const MAX_LEVELS: usize = 8;
/// Names read from one folder at most. A folder with more is not a project
/// root anyone works in, and reading it all would slow every prompt.
const MAX_NAMES: usize = 5000;

/// The tools the project around `folder` calls for, the nearest file first.
///
/// Looks at `folder` and, when it is inside a Git repository, at every
/// folder above it up to the root of the repository: a terminal in `ui/`
/// still belongs to the project whose `Cargo.toml` is one folder up. Asked
/// after every command, so only file names are read.
///
/// The search never reaches `ceiling` (the home folder) or what is above it,
/// unless `folder` is `ceiling` itself: some people keep their home folder in
/// a repository, and what it holds says nothing about the projects inside it.
pub fn project_needs(folder: &Path, ceiling: Option<&Path>) -> Vec<Need> {
    let mut needs: Vec<Need> = Vec::new();
    for dir in project_folders(folder, ceiling) {
        let names = names_in(dir);
        for tool in TOOLS {
            if needs.iter().any(|need| need.tool == tool.id) {
                continue;
            }
            let found = names
                .iter()
                .find(|name| tool.markers.iter().any(|marker| matches(marker, name)));
            if let Some(name) = found {
                needs.push(Need {
                    tool: tool.id,
                    because: name.clone(),
                });
            }
        }
    }
    needs
}

/// `folder`, and the folders above it up to the root of its repository when
/// it is in one, below `ceiling`.
fn project_folders<'a>(folder: &'a Path, ceiling: Option<&Path>) -> Vec<&'a Path> {
    let mut chain: Vec<&Path> = Vec::new();
    for dir in folder.ancestors().take(MAX_LEVELS) {
        if !chain.is_empty() && ceiling.is_some_and(|ceiling| is_at_or_above(dir, ceiling)) {
            break;
        }
        chain.push(dir);
    }
    match chain.iter().position(|dir| dir.join(".git").exists()) {
        Some(root) => chain[..=root].to_vec(),
        None => vec![folder],
    }
}

/// Whether `dir` is `ceiling` or a folder that holds it. Windows does not
/// mind upper and lower case in paths, and a shell may report either.
fn is_at_or_above(dir: &Path, ceiling: &Path) -> bool {
    if cfg!(windows) {
        let fold = |path: &Path| path.to_string_lossy().to_lowercase();
        let (dir, ceiling) = (fold(dir), fold(ceiling));
        let dir = dir.trim_end_matches(['\\', '/']);
        ceiling == dir
            || ceiling
                .strip_prefix(dir)
                .is_some_and(|rest| rest.starts_with(['\\', '/']))
    } else {
        ceiling.starts_with(dir)
    }
}

fn names_in(dir: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .take(MAX_NAMES)
        .filter_map(|entry| entry.file_name().into_string().ok())
        .collect()
}

/// Whether the file `name` is the one `marker` stands for: the same name, or
/// any name with its extension when it reads `*.ext`. Case does not count:
/// Windows and macOS do not mind it, and nobody names two files apart by it.
fn matches(marker: &str, name: &str) -> bool {
    match marker.strip_prefix('*') {
        Some(extension) => {
            name.len() > extension.len()
                && name
                    .get(name.len() - extension.len()..)
                    .is_some_and(|end| end.eq_ignore_ascii_case(extension))
        }
        None => name.eq_ignore_ascii_case(marker),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// What a folder calls for, with the search stopped at the system's
    /// temporary folder: the machine running the tests may keep a repository
    /// above it, in the home folder for example.
    fn needs_in(folder: &Path) -> Vec<Need> {
        project_needs(folder, Some(&std::env::temp_dir()))
    }

    fn tools(needs: &[Need]) -> Vec<(&str, &str)> {
        needs
            .iter()
            .map(|need| (need.tool, need.because.as_str()))
            .collect()
    }

    #[test]
    fn the_files_of_a_folder_name_its_tools() {
        let dir = tempfile::tempdir().unwrap();
        for name in ["package.json", "Cargo.toml", "Dockerfile", "notes.txt"] {
            fs::write(dir.path().join(name), "").unwrap();
        }

        let needs = needs_in(dir.path());
        let mut found = tools(&needs);
        found.sort();
        assert_eq!(
            found,
            [
                ("docker", "Dockerfile"),
                ("node", "package.json"),
                ("rust", "Cargo.toml"),
            ]
        );
    }

    #[test]
    fn an_extension_stands_for_any_file_with_it() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("Shop.Api.csproj"), "").unwrap();

        assert_eq!(
            tools(&needs_in(dir.path())),
            [("dotnet", "Shop.Api.csproj")]
        );
        assert!(!matches("*.csproj", ".csproj.bak"));
        assert!(!matches("*.csproj", ".csproj"));
    }

    #[test]
    fn inside_a_repository_the_folders_up_to_its_root_count() {
        let repo = tempfile::tempdir().unwrap();
        fs::create_dir(repo.path().join(".git")).unwrap();
        fs::write(repo.path().join("Cargo.toml"), "").unwrap();
        let ui = repo.path().join("ui");
        fs::create_dir(&ui).unwrap();
        fs::write(ui.join("package.json"), "").unwrap();

        let needs = needs_in(&ui);
        let mut found = tools(&needs);
        found.sort();
        assert_eq!(
            found,
            [
                ("git", ".git"),
                ("node", "package.json"),
                ("rust", "Cargo.toml")
            ]
        );
    }

    #[test]
    fn outside_a_repository_only_the_folder_itself_counts() {
        let parent = tempfile::tempdir().unwrap();
        fs::write(parent.path().join("package.json"), "").unwrap();
        let child = parent.path().join("child");
        fs::create_dir(&child).unwrap();

        assert!(needs_in(&child).is_empty());
    }

    #[test]
    fn the_nearest_file_names_the_tool() {
        let repo = tempfile::tempdir().unwrap();
        fs::create_dir(repo.path().join(".git")).unwrap();
        fs::write(repo.path().join("requirements.txt"), "").unwrap();
        let app = repo.path().join("app");
        fs::create_dir(&app).unwrap();
        fs::write(app.join("pyproject.toml"), "").unwrap();

        let found = needs_in(&app);
        let python = found.iter().find(|need| need.tool == "python").unwrap();
        assert_eq!(python.because, "pyproject.toml");
    }

    #[test]
    fn a_missing_folder_calls_for_nothing() {
        let dir = tempfile::tempdir().unwrap();
        assert!(needs_in(&dir.path().join("gone")).is_empty());
    }

    #[test]
    fn a_home_folder_kept_in_a_repository_is_not_a_project() {
        let home = tempfile::tempdir().unwrap();
        fs::create_dir(home.path().join(".git")).unwrap();
        fs::write(home.path().join("package.json"), "").unwrap();
        let project = home.path().join("Desktop").join("shop");
        fs::create_dir_all(&project).unwrap();
        fs::write(project.join("go.mod"), "").unwrap();

        // From a folder inside it, the home folder does not count.
        assert_eq!(
            tools(&project_needs(&project, Some(home.path()))),
            [("go", "go.mod")]
        );
        // In the home folder itself, its files do.
        let needs = project_needs(home.path(), Some(home.path()));
        let mut found = tools(&needs);
        found.sort();
        assert_eq!(found, [("git", ".git"), ("node", "package.json")]);
        // Upper and lower case do not matter on Windows.
        if cfg!(windows) {
            let upper = PathBuf::from(home.path().to_string_lossy().to_uppercase());
            assert_eq!(
                tools(&project_needs(&project, Some(&upper))),
                [("go", "go.mod")]
            );
        }
    }

    #[test]
    fn a_folder_above_the_home_folder_is_never_searched() {
        assert!(is_at_or_above(Path::new("/"), Path::new("/home/ana")));
        assert!(is_at_or_above(
            Path::new("/home/ana"),
            Path::new("/home/ana")
        ));
        assert!(!is_at_or_above(
            Path::new("/home/ana/src"),
            Path::new("/home/ana")
        ));
        assert!(!is_at_or_above(
            Path::new("/home/an"),
            Path::new("/home/ana")
        ));
    }
}
