//! The GitHub repository of a folder, read from the files Git keeps.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};

use crate::{head_file, is_on_another_machine, read_start};

/// A repository's `config` is a few lines. More than this is something else.
const MAX_CONFIG_BYTES: u64 = 256 * 1024;
const MAX_REPOSITORIES: usize = 10;

/// The GitHub repositories (`owner/name`) the repository of `folder` is
/// connected to, the one called `origin` first. The search upwards ends at
/// `home`: a home folder kept in Git says nothing about the projects in it.
pub fn github_repositories(folder: &Path, home: Option<&Path>) -> Vec<String> {
    folder
        .ancestors()
        .take_while(|path| home != Some(*path))
        .find_map(head_file)
        .and_then(|head| read_config(&config_file(head.parent()?)))
        .map(|config| repositories_in(&config))
        .unwrap_or_default()
}

/// The configuration of the Git folder `git`. A worktree has none of its
/// own: `commondir` points at the repository it came from.
fn config_file(git: &Path) -> PathBuf {
    read_start(&git.join("commondir"))
        .map(|common| common.trim().to_owned())
        .filter(|common| !common.is_empty() && !is_on_another_machine(common))
        .map_or_else(|| git.to_path_buf(), |common| git.join(common))
        .join("config")
}

fn read_config(path: &Path) -> Option<String> {
    let mut text = Vec::new();
    fs::File::open(path)
        .ok()?
        .take(MAX_CONFIG_BYTES)
        .read_to_end(&mut text)
        .ok()?;
    Some(String::from_utf8_lossy(&text).into_owned())
}

fn repositories_in(config: &str) -> Vec<String> {
    let mut remote = None;
    let mut found: Vec<(bool, String)> = Vec::new();
    for line in config.lines().map(str::trim) {
        if line.starts_with('[') {
            remote = line
                .strip_prefix("[remote \"")
                .and_then(|rest| rest.strip_suffix("\"]"));
            continue;
        }
        let (Some(remote), Some((key, value))) = (remote, line.split_once('=')) else {
            continue;
        };
        if !key.trim().eq_ignore_ascii_case("url") {
            continue;
        }
        let Some(name) = github_repository(value.trim().trim_matches('"')) else {
            continue;
        };
        if !found.iter().any(|(_, known)| *known == name) {
            found.push((remote == "origin", name));
        }
    }
    found.sort_by_key(|(origin, _)| !origin);
    found.truncate(MAX_REPOSITORIES);
    found.into_iter().map(|(_, name)| name).collect()
}

/// `owner/name` of an address of GitHub, in any of the ways Git takes it.
fn github_repository(url: &str) -> Option<String> {
    let (host, path) = match url.split_once("://") {
        Some((_, rest)) => rest.split_once('/')?,
        None => url.split_once(':')?,
    };
    let host = host.rsplit('@').next()?;
    let host = host.split(':').next()?.to_ascii_lowercase();
    // `github.com-work`: the usual name in `~/.ssh/config` for a second account.
    let is_github = matches!(
        host.as_str(),
        "github.com" | "www.github.com" | "ssh.github.com"
    ) || host.starts_with("github.com-");
    let path = path.trim_matches('/');
    let (owner, name) = path.strip_suffix(".git").unwrap_or(path).split_once('/')?;
    let is_name = |part: &str| {
        !part.is_empty()
            && part.len() <= 100
            && part
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_' | b'.'))
    };
    (is_github && is_name(owner) && is_name(name)).then(|| format!("{owner}/{name}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_way_of_writing_a_repository() {
        for url in [
            "https://github.com/me/web.git",
            "https://github.com/me/web",
            "https://github.com/me/web/",
            "https://token@GitHub.com/me/web.git",
            "git@github.com:me/web.git",
            "git@github.com-work:me/web.git",
            "ssh://git@github.com:22/me/web.git",
            "git://github.com/me/web.git",
        ] {
            assert_eq!(github_repository(url).as_deref(), Some("me/web"), "{url}");
        }
        for url in [
            "https://gitlab.com/me/web.git",
            "https://github.com.evil.com/me/web",
            "https://evil.com/github.com/me/web",
            "https://github.com/me",
            "https://github.com/me/web/tree",
            "https://github.com/me/w b",
            "C:\\repos\\web",
            "../web",
            "",
        ] {
            assert_eq!(github_repository(url), None, "{url}");
        }
    }

    #[test]
    fn origin_goes_first_and_only_remotes_count() {
        let config = "[core]\n\turl = https://github.com/no/no\n[remote \"upstream\"]\n\turl = https://github.com/team/web.git\n\
            [remote \"origin\"]\n\turl = git@github.com:me/web.git\n\tpushurl = https://github.com/no/push\n[branch \"main\"]\n\tremote = origin\n";
        assert_eq!(repositories_in(config), ["me/web", "team/web"]);
    }

    #[test]
    fn a_worktree_has_the_repository_it_came_from() {
        let root = tempfile::tempdir().unwrap();
        let git = root.path().join("web/.git");
        let own = git.join("worktrees/fix");
        let worktree = root.path().join("fix");
        fs::create_dir_all(&own).unwrap();
        fs::create_dir_all(worktree.join("src")).unwrap();
        fs::write(git.join("HEAD"), "ref: refs/heads/main\n").unwrap();
        fs::write(
            git.join("config"),
            "[remote \"origin\"]\n\turl = https://github.com/me/web\n",
        )
        .unwrap();
        fs::write(own.join("HEAD"), "ref: refs/heads/fix\n").unwrap();
        fs::write(own.join("commondir"), "../..\n").unwrap();
        fs::write(worktree.join(".git"), "gitdir: ../web/.git/worktrees/fix\n").unwrap();

        assert_eq!(github_repositories(&worktree.join("src"), None), ["me/web"]);
        assert_eq!(
            github_repositories(&root.path().join("web"), None),
            ["me/web"]
        );
        // A home folder in Git is not the project of what is inside it.
        let home = root.path().join("web");
        fs::create_dir_all(home.join("notes")).unwrap();
        assert!(github_repositories(&home.join("notes"), Some(&home)).is_empty());
    }
}
