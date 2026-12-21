//! Projects: named folders, each with the terminals the user keeps in it,
//! and the sets in which the user groups some of those terminals.
//!
//! This is what the user builds while working, not configuration they type,
//! so it lives in its own JSON file that the app reads and writes. Only the
//! layout is saved (which terminals exist and what they run), never their
//! output or history.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::{ConfigError, APP_DIR};

/// Everything saved between runs.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Workspace {
    pub projects: Vec<Project>,
    /// Sets of versions up to 0.3A, which lived outside projects. They are
    /// read so that `load` can move them into projects, and never written.
    #[serde(rename = "sets", skip_serializing)]
    old_sets: Vec<OldSet>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Project {
    /// Stable key chosen when the project is created.
    pub id: String,
    pub name: String,
    /// Folder the project's terminals start in.
    pub path: String,
    /// Terminals of the project outside its sets.
    #[serde(default)]
    pub terminals: Vec<SavedTerminal>,
    /// Terminals of the project the user chose to group.
    #[serde(default)]
    pub sets: Vec<TerminalSet>,
}

/// Terminals of one project that the user grouped, to work with them together.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TerminalSet {
    /// Stable key chosen when the set is created.
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub terminals: Vec<SavedTerminal>,
}

/// A terminal to offer again on the next run. It is started only when the
/// user opens it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedTerminal {
    pub title: String,
    pub shell_id: String,
    /// Command run when the terminal starts, for example an AI agent.
    #[serde(default)]
    pub command: Option<String>,
}

/// A set as versions up to 0.3A saved it: terminals of several projects,
/// and of folders the user chose for the set alone.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
struct OldSet {
    id: String,
    name: String,
    #[serde(default)]
    terminals: Vec<OldSetTerminal>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
struct OldSetTerminal {
    #[serde(flatten)]
    terminal: SavedTerminal,
    /// The project whose folder it started in.
    #[serde(default)]
    project: Option<String>,
    /// The folder it started in, chosen for the set.
    #[serde(default)]
    folder: Option<String>,
}

/// Where the workspace file lives on this system.
pub fn workspace_path() -> Option<PathBuf> {
    Some(dirs::config_dir()?.join(APP_DIR).join("workspace.json"))
}

impl Workspace {
    /// Reads the file at `path`. A missing file is an empty workspace.
    ///
    /// A file that cannot be read as a workspace is moved aside (`.bad`)
    /// and reported: the next save would otherwise overwrite the only copy
    /// of the user's projects.
    pub fn load(path: &Path) -> Result<Self, ConfigError> {
        if !path.exists() {
            return Ok(Self::default());
        }
        let text = fs::read_to_string(path)?;
        let mut workspace: Self = serde_json::from_str(&text).map_err(|error| {
            let _ = fs::rename(path, path.with_extension("json.bad"));
            ConfigError::Workspace(error)
        })?;
        workspace.adopt_old_sets();
        Ok(workspace)
    }

    /// Writes the file at `path`. The content goes to a temporary file first
    /// and replaces the old one in a single step, so a crash in the middle
    /// cannot leave half a file.
    pub fn save(&self, path: &Path) -> Result<(), ConfigError> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        let text = serde_json::to_string_pretty(self).map_err(ConfigError::Workspace)?;
        let temporary = path.with_extension("json.tmp");
        fs::write(&temporary, text)?;
        fs::rename(&temporary, path)?;
        Ok(())
    }

    /// Folder of the project `id`, if the project exists and the folder is
    /// still there (it may be on a drive that is not connected).
    pub fn project_dir(&self, id: &str) -> Option<PathBuf> {
        let project = self.projects.iter().find(|project| project.id == id)?;
        let folder = PathBuf::from(&project.path);
        folder.is_dir().then_some(folder)
    }

    /// Moves the sets of an older version into projects, now that a set
    /// belongs to one project.
    ///
    /// Each terminal goes to the project it started in. One that started in
    /// a folder chosen for the set goes to the project of that folder, made
    /// for it if there is none: the user chose the folder, and the terminal
    /// is kept. In each project that gets two or more terminals of a set,
    /// they stay together as a set of the same name; a single one is kept
    /// as a terminal of the project. Terminals that started in the home
    /// folder had no project, and the terminals outside projects are not
    /// saved, so they are left out.
    ///
    /// The result depends only on the file, so reading it again before the
    /// app saves gives the same projects with the same ids.
    fn adopt_old_sets(&mut self) {
        for old in std::mem::take(&mut self.old_sets) {
            // The terminals of the set, by the project they go to, in order.
            let mut by_project: Vec<(String, Vec<SavedTerminal>)> = Vec::new();
            for (
                index,
                OldSetTerminal {
                    terminal,
                    project,
                    folder,
                },
            ) in old.terminals.into_iter().enumerate()
            {
                let target = match (folder, project) {
                    (Some(folder), _) => Some(self.project_for_folder(&folder, &old.id, index)),
                    (None, Some(project)) => self
                        .projects
                        .iter()
                        .any(|candidate| candidate.id == project)
                        .then_some(project),
                    (None, None) => None,
                };
                let Some(target) = target else { continue };
                match by_project.iter_mut().find(|(id, _)| *id == target) {
                    Some((_, terminals)) => terminals.push(terminal),
                    None => by_project.push((target, vec![terminal])),
                }
            }

            let mut first = true;
            for (project_id, terminals) in by_project {
                let Some(project) = self
                    .projects
                    .iter_mut()
                    .find(|project| project.id == project_id)
                else {
                    continue;
                };
                if terminals.len() < 2 {
                    project.terminals.extend(terminals);
                    continue;
                }
                let id = if first {
                    old.id.clone()
                } else {
                    format!("{}-{}", old.id, project.id)
                };
                first = false;
                project.sets.push(TerminalSet {
                    id,
                    name: old.name.clone(),
                    terminals,
                });
            }
        }
    }

    /// The id of the project whose folder is `folder`, made for it when no
    /// project has it. Its id comes from the set and the place of the
    /// terminal in it, its name from the folder.
    fn project_for_folder(&mut self, folder: &str, set: &str, index: usize) -> String {
        if let Some(project) = self.projects.iter().find(|project| project.path == folder) {
            return project.id.clone();
        }
        let name = Path::new(folder)
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_else(|| folder.to_owned());
        let id = format!("{set}-folder-{index}");
        self.projects.push(Project {
            id: id.clone(),
            name,
            path: folder.to_owned(),
            terminals: Vec::new(),
            sets: Vec::new(),
        });
        id
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn terminal(title: &str, command: Option<&str>) -> SavedTerminal {
        SavedTerminal {
            title: title.into(),
            shell_id: "pwsh".into(),
            command: command.map(Into::into),
        }
    }

    fn sample(path: &Path) -> Workspace {
        Workspace {
            projects: vec![Project {
                id: "p1".into(),
                name: "Web".into(),
                path: path.to_string_lossy().into_owned(),
                terminals: vec![terminal("Servidor", None)],
                sets: vec![TerminalSet {
                    id: "s1".into(),
                    name: "Agentes".into(),
                    terminals: vec![
                        terminal("Claude Code", Some("claude")),
                        terminal("Codex", Some("codex")),
                    ],
                }],
            }],
            old_sets: Vec::new(),
        }
    }

    #[test]
    fn a_missing_file_is_an_empty_workspace() {
        let folder = tempfile::tempdir().unwrap();

        let workspace = Workspace::load(&folder.path().join("workspace.json")).unwrap();

        assert_eq!(workspace, Workspace::default());
    }

    #[test]
    fn what_is_saved_is_what_is_loaded() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("nested").join("workspace.json");
        let workspace = sample(folder.path());

        workspace.save(&file).unwrap();

        assert_eq!(Workspace::load(&file).unwrap(), workspace);
        assert!(!file.with_extension("json.tmp").exists());
    }

    #[test]
    fn a_broken_file_is_kept_aside_instead_of_overwritten() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("workspace.json");
        fs::write(&file, "{ not json").unwrap();

        assert!(Workspace::load(&file).is_err());

        assert!(!file.exists());
        assert_eq!(
            fs::read_to_string(file.with_extension("json.bad")).unwrap(),
            "{ not json"
        );
    }

    #[test]
    fn a_project_resolves_to_its_folder_only_while_it_exists() {
        let folder = tempfile::tempdir().unwrap();
        let mut workspace = sample(folder.path());

        assert_eq!(workspace.project_dir("p1").unwrap(), folder.path());
        assert_eq!(workspace.project_dir("unknown"), None);

        workspace.projects[0].path = folder.path().join("gone").to_string_lossy().into_owned();
        assert_eq!(workspace.project_dir("p1"), None);
    }

    #[test]
    fn terminals_sets_and_commands_are_optional_in_the_file() {
        let workspace: Workspace =
            serde_json::from_str(r#"{"projects":[{"id":"a","name":"A","path":"/tmp"}]}"#).unwrap();

        assert!(workspace.projects[0].terminals.is_empty());
        assert!(
            workspace.projects[0].sets.is_empty(),
            "a file of an older version has no sets in its projects"
        );
    }

    /// A file of 0.3A: a set with two terminals of `web`, one of `api`, two
    /// in a folder chosen for the set, and one in the home folder.
    const OLD_FILE: &str = r#"{
      "projects": [
        { "id": "web", "name": "Web", "path": "/work/web", "terminals": [
          { "title": "Servidor", "shell_id": "pwsh", "command": null } ] },
        { "id": "api", "name": "Api", "path": "/work/api", "terminals": [] }
      ],
      "sets": [
        { "id": "s1", "name": "Agentes", "folders": ["/work/docs"], "terminals": [
          { "title": "Claude Code", "shell_id": "pwsh", "command": "claude", "project": "web" },
          { "title": "Codex", "shell_id": "pwsh", "command": "codex", "project": "api" },
          { "title": "Gemini", "shell_id": "pwsh", "command": "gemini", "project": "web" },
          { "title": "Notas", "shell_id": "pwsh", "command": null, "folder": "/work/docs" },
          { "title": "Casa", "shell_id": "pwsh", "command": null, "project": null },
          { "title": "Copilot", "shell_id": "pwsh", "command": "copilot", "folder": "/work/docs" }
        ] }
      ]
    }"#;

    #[test]
    fn a_set_of_an_older_version_moves_into_the_projects_of_its_terminals() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("workspace.json");
        fs::write(&file, OLD_FILE).unwrap();

        let workspace = Workspace::load(&file).unwrap();

        let [web, api, docs] = &workspace.projects[..] else {
            panic!("three projects: {:?}", workspace.projects);
        };
        // Two of `web` stay together, under the same name and id.
        assert_eq!(web.terminals, vec![terminal("Servidor", None)]);
        assert_eq!(
            web.sets,
            vec![TerminalSet {
                id: "s1".into(),
                name: "Agentes".into(),
                terminals: vec![
                    terminal("Claude Code", Some("claude")),
                    terminal("Gemini", Some("gemini")),
                ],
            }]
        );
        // A single one is a terminal of its project.
        assert_eq!(api.terminals, vec![terminal("Codex", Some("codex"))]);
        assert!(api.sets.is_empty());
        // The folder chosen for the set becomes a project, with its own set.
        assert_eq!(
            (docs.name.as_str(), docs.path.as_str()),
            ("docs", "/work/docs")
        );
        assert_eq!(docs.sets[0].id, "s1-s1-folder-3");
        assert_eq!(docs.sets[0].terminals.len(), 2);
        // The one of the home folder had no project: it is not kept.
        let all = workspace.projects.iter().flat_map(|p| {
            p.terminals
                .iter()
                .chain(p.sets.iter().flat_map(|s| &s.terminals))
        });
        assert!(all.clone().all(|t| t.title != "Casa"));
        assert_eq!(all.count(), 6);
    }

    #[test]
    fn an_older_file_is_adopted_the_same_way_each_time_and_saved_the_new_way() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("workspace.json");
        fs::write(&file, OLD_FILE).unwrap();

        let first = Workspace::load(&file).unwrap();
        assert_eq!(Workspace::load(&file).unwrap(), first);

        first.save(&file).unwrap();
        let text = fs::read_to_string(&file).unwrap();
        assert!(!text.contains("\"folder\"") && !text.contains("\"project\""));
        assert_eq!(Workspace::load(&file).unwrap(), first);
    }

    #[test]
    fn a_folder_of_an_old_set_that_is_already_a_project_joins_it() {
        let text = OLD_FILE.replace("/work/docs", "/work/api");
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("workspace.json");
        fs::write(&file, text).unwrap();

        let workspace = Workspace::load(&file).unwrap();

        assert_eq!(workspace.projects.len(), 2);
        let api = &workspace.projects[1];
        assert_eq!(api.sets[0].id, "s1-api");
        let titles: Vec<_> = api.sets[0]
            .terminals
            .iter()
            .map(|t| t.title.as_str())
            .collect();
        assert_eq!(titles, ["Codex", "Notas", "Copilot"]);
    }
}
