//! What the browser of the panel opens: web pages, and nothing else.
//!
//! An agent, or a page, could ask for a file of this machine (`file:`), a
//! script (`javascript:`) or a program of the system (`ms-settings:`,
//! `vscode:`). Only `http`, `https` and the empty page go through.

use url::Url;

/// The empty page a new tab shows.
pub const BLANK: &str = "about:blank";

/// Where text typed in the address bar that is not an address is searched.
const SEARCH: &str = "https://duckduckgo.com/";

/// Whether `url` is an address the browser may show.
///
/// The pages of the app itself are not: on Windows they are served from
/// names under `localhost` (`tauri.localhost`, `ipc.localhost`), and a
/// tab showing them would hold the app's own controls.
pub fn is_web(url: &Url) -> bool {
    match url.scheme() {
        "http" | "https" => url
            .host_str()
            .is_some_and(|host| !host.is_empty() && !is_app_host(host)),
        "about" => url.as_str() == BLANK,
        _ => false,
    }
}

/// A name under `localhost`, where the app serves itself. `localhost` alone
/// is any program of this machine, such as a project's server, and opens.
fn is_app_host(host: &str) -> bool {
    let host = host.trim_end_matches('.').to_ascii_lowercase();
    host.ends_with(".localhost")
}

/// The web address `text` stands for, or `None` when it is not one.
///
/// `example.com/a` and `localhost:3000` are web addresses without their
/// scheme: `https` is added, or `http` for this machine. Any other scheme is
/// refused.
pub fn web_address(text: &str) -> Option<String> {
    let text = text.trim();
    if text.is_empty() || text.chars().any(char::is_whitespace) {
        return None;
    }
    if text == BLANK {
        return Some(BLANK.to_owned());
    }
    let with_scheme = if has_scheme(text) {
        text.to_owned()
    } else if looks_like_host(text) {
        let scheme = if is_this_machine(text) {
            "http"
        } else {
            "https"
        };
        format!("{scheme}://{text}")
    } else {
        return None;
    };
    let url = Url::parse(&with_scheme).ok()?;
    is_web(&url).then(|| url.to_string())
}

/// What the address bar opens for `text`: the address it is, or a search
/// for it.
pub fn address_or_search(text: &str) -> Option<String> {
    let text = text.trim();
    if text.is_empty() {
        return None;
    }
    if let Some(address) = web_address(text) {
        return Some(address);
    }
    // A scheme that is not the web is refused, not searched for.
    if has_scheme(text) && !text.contains(char::is_whitespace) {
        return None;
    }
    let mut search = Url::parse(SEARCH).ok()?;
    search.query_pairs_mut().append_pair("q", text);
    Some(search.to_string())
}

/// `scheme:` at the start, as in `https://` or `mailto:`. A port after a
/// host (`localhost:3000`) is not a scheme.
fn has_scheme(text: &str) -> bool {
    let Some((scheme, rest)) = text.split_once(':') else {
        return false;
    };
    let valid = scheme
        .chars()
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic())
        && scheme
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.'));
    let port = rest
        .split(['/', '?', '#'])
        .next()
        .is_some_and(|port| !port.is_empty() && port.chars().all(|c| c.is_ascii_digit()));
    valid && !(port && looks_like_host(scheme))
}

/// A host name with a dot (`example.com`), an address (`10.0.0.1`), or
/// this machine.
fn looks_like_host(text: &str) -> bool {
    let host = text.split(['/', '?', '#', ':']).next().unwrap_or_default();
    !host.is_empty() && (host.contains('.') || host.eq_ignore_ascii_case("localhost"))
}

fn is_this_machine(text: &str) -> bool {
    let host = text.split(['/', '?', '#', ':']).next().unwrap_or_default();
    host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1"
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn web_pages_open() {
        assert_eq!(
            web_address("https://example.com/a?b=1").as_deref(),
            Some("https://example.com/a?b=1")
        );
        assert_eq!(
            web_address("http://example.com").as_deref(),
            Some("http://example.com/")
        );
        assert_eq!(
            web_address(" example.com/docs ").as_deref(),
            Some("https://example.com/docs")
        );
        assert_eq!(
            web_address("localhost:5173").as_deref(),
            Some("http://localhost:5173/")
        );
        assert_eq!(
            web_address("127.0.0.1:8080/x").as_deref(),
            Some("http://127.0.0.1:8080/x")
        );
        assert_eq!(web_address("about:blank").as_deref(), Some("about:blank"));
    }

    #[test]
    fn nothing_else_opens() {
        for text in [
            "",
            "file:///C:/Windows/win.ini",
            "javascript:alert(1)",
            "data:text/html,<b>x</b>",
            "ms-settings:privacy",
            "vscode://file/c:/x",
            "about:config",
            "chrome://settings",
            "edge://settings",
            "notes",
            "two words",
            "https://",
        ] {
            assert_eq!(web_address(text), None, "{text}");
        }
    }

    #[test]
    fn what_is_not_an_address_is_searched_for() {
        assert_eq!(
            address_or_search("rust borrow checker").as_deref(),
            Some("https://duckduckgo.com/?q=rust+borrow+checker")
        );
        assert_eq!(
            address_or_search("example.com").as_deref(),
            Some("https://example.com/")
        );
        // Another scheme is refused, not searched for.
        assert_eq!(address_or_search("file:///C:/x"), None);
        assert_eq!(address_or_search("javascript:alert(1)"), None);
        assert_eq!(address_or_search("   "), None);
    }

    #[test]
    fn a_page_may_only_go_to_web_pages() {
        let ok = |text: &str| is_web(&Url::parse(text).unwrap());
        assert!(ok("https://example.com"));
        assert!(ok("about:blank"));
        assert!(!ok("file:///etc/passwd"));
        assert!(!ok("ms-settings:privacy"));
        assert!(!ok("about:settings"));
    }

    #[test]
    fn the_pages_of_the_app_never_open() {
        for text in [
            "http://tauri.localhost/",
            "https://tauri.localhost/index.html",
            "http://ipc.localhost/pty_spawn",
            "http://asset.localhost/x",
            "http://TAURI.LOCALHOST./",
        ] {
            assert!(!is_web(&Url::parse(text).unwrap()), "{text}");
            assert_eq!(web_address(text), None, "{text}");
        }
        assert_eq!(web_address("tauri.localhost"), None);
        // A project's own server does.
        assert!(is_web(&Url::parse("http://localhost:3000/").unwrap()));
    }
}
