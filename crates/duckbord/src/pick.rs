//! Which board goes with which folder. A board linked to a GitHub Project
//! says its repositories, and a folder says its own.

use serde_json::Value;

/// How well a board goes with the repositories of a folder.
#[derive(PartialEq, Eq, PartialOrd, Ord)]
enum Match {
    /// Some of its cards are issues of one of them.
    Cards,
    /// Its new cards become issues of one of them.
    Board,
}

fn matches(board: &Value, repos: &[String]) -> Option<Match> {
    let ours = |name: &Value| {
        name.as_str()
            .is_some_and(|name| repos.iter().any(|repo| repo.eq_ignore_ascii_case(name)))
    };
    let github = &board["github"];
    if ours(&github["repo"]) {
        return Some(Match::Board);
    }
    let cards = github["repos"].as_array()?;
    cards.iter().any(ours).then_some(Match::Cards)
}

/// The best of `found`, when there is only one: between two, nobody guesses.
fn only_best<T>(found: impl Iterator<Item = (Match, T)>) -> Option<T> {
    let mut found: Vec<_> = found.collect();
    found.sort_by(|(a, _), (b, _)| b.cmp(a));
    let mut found = found.into_iter();
    let (how, first) = found.next()?;
    found
        .next()
        .is_none_or(|(next, _)| next < how)
        .then_some(first)
}

fn boards_of(view: &Value) -> impl Iterator<Item = &Value> {
    view["boards"].as_array().into_iter().flatten()
}

/// The id of the board of a folder with the repositories `repos`.
pub fn board_for<'a>(view: &'a Value, repos: &[String]) -> Option<&'a str> {
    let found =
        boards_of(view).filter_map(|board| Some((matches(board, repos)?, board["id"].as_str()?)));
    only_best(found)
}

/// Whether the board `id` is there.
pub fn has(view: &Value, id: &str) -> bool {
    boards_of(view).any(|board| board["id"] == id)
}

/// Which of the folders, each with its repositories, the board `id` is of.
/// Gives its place in `folders` and the name of the board.
pub fn folder_for(view: &Value, id: &str, folders: &[Vec<String>]) -> Option<(usize, String)> {
    let board = boards_of(view).find(|board| board["id"] == id)?;
    let found = folders
        .iter()
        .enumerate()
        .filter_map(|(at, repos)| Some((matches(board, repos)?, at)));
    Some((only_best(found)?, board["name"].as_str()?.to_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn repos(names: &[&str]) -> Vec<String> {
        names.iter().map(|&name| name.to_owned()).collect()
    }

    fn view() -> Value {
        json!({ "boards": [
            { "id": "web", "name": "Web", "github": { "repo": "me/web", "repos": ["me/web", "me/api"] } },
            { "id": "ops", "name": "Ops", "github": { "repo": null, "repos": ["me/infra", "me/web"] } },
            { "id": "a", "name": "A", "github": { "repo": "me/two", "repos": [] } },
            { "id": "b", "name": "B", "github": { "repo": "me/two", "repos": [] } },
            { "id": "mine", "name": "Mine", "github": null },
            { "id": "old", "name": "From a DuckBord that does not say it" },
        ]})
    }

    #[test]
    fn a_folder_has_the_board_of_its_repository() {
        let view = view();
        let board = |names: &[&str]| board_for(&view, &repos(names));
        // Both have issues of it, but only one is its board.
        assert_eq!(board(&["Me/Web"]), Some("web"));
        assert_eq!(board(&["me/api"]), Some("web"));
        assert_eq!(board(&["me/infra"]), Some("ops"));
        assert_eq!(board(&["me/two"]), None);
        assert_eq!(board(&["me/other"]), None);
        assert_eq!(board(&[]), None);
        assert_eq!(board_for(&json!({}), &repos(&["me/web"])), None);
        assert!(has(&view, "mine") && !has(&view, "nothing"));
    }

    #[test]
    fn a_board_has_the_folder_of_its_repository() {
        let view = view();
        let folders = [repos(&[]), repos(&["me/api"]), repos(&["me/web", "x/web"])];
        let folder = |id: &str, count: usize| folder_for(&view, id, &folders[..count]);
        assert_eq!(folder("web", 3), Some((2, "Web".into())));
        assert_eq!(folder("web", 2), Some((1, "Web".into())));
        assert_eq!(folder("web", 1), None);
        assert_eq!(folder("mine", 3), None);
        assert_eq!(folder("nothing", 3), None);
        // Two copies of the same repository: the user says which.
        let twice = [repos(&["me/web"]), repos(&["me/web"])];
        assert_eq!(folder_for(&view, "web", &twice), None);
    }
}
