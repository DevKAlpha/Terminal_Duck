//! DuckBord itself in the side panel: its own page, with the same boards as
//! its window, in a web view placed where the panel leaves room for it.
//!
//! The page has an address, `duckbord.localhost`, that exists only for that
//! web view. Every request it makes goes to the DuckBord of this computer
//! through the same private channel the agents use, and DuckBord answers with
//! its own files and boards (`apps/desktop/src/panel.ts` there). So there is no
//! port to reach it by, nothing of it is copied here, and it is always the page
//! of the DuckBord that is installed.
//!
//! The page can call nothing of this app: only the main web view holds a
//! capability. It shows nothing but DuckBord, and keeps nothing on disk.

use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Duration;

use base64::Engine as _;
use serde::Serialize;
use serde_json::{json, Value};
use tauri::http::{header, Request, Response};
use tauri::webview::{Color, DownloadEvent, NewWindowResponse};
use tauri::{
    AppHandle, Emitter, Manager, UriSchemeContext, UriSchemeResponder, Url, Webview,
    WebviewBuilder, WebviewUrl, Wry,
};
use tauri_plugin_opener::OpenerExt;
use term_duckbord::card_link::{is_id, CardLink};
use term_duckbord::Boards;

use crate::browser::{with_window_switches, Area};
use crate::duckbord::{self, DuckBord};

/// The web view, and the scheme of its address. Windows writes the address as
/// `http://duckbord.localhost`.
pub const LABEL: &str = "duckbord";
const HOST: &str = "duckbord.localhost";
/// Event that tells the UI what happened with the page.
const EVENT: &str = "duckbord-page";
/// A page nobody looks at is let go after this long, so DuckBord can close too.
const KEPT_HIDDEN: Duration = Duration::from_secs(5 * 60);
/// How many requests are on their way at once. The page asks for all its files
/// together, each in a conversation of its own, and DuckBord lets in 32, the
/// agents included.
const AT_ONCE: usize = 12;
/// The colour of DuckBord's page while it loads.
const BACKGROUND: Color = Color(22, 22, 24, 255);

/// What the UI hears about the page.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case")]
enum News {
    /// DuckBord closed, and the page with it.
    Closed,
    /// DuckBord answered, but not with its page: why, in its words.
    Refused(String),
    /// A file was saved from the page.
    Saved(String),
}

/// Lets `AT_ONCE` through; the others wait for one to end.
#[derive(Default)]
struct Turns {
    taken: Mutex<usize>,
    free: Condvar,
}

impl Turns {
    fn run<T>(&self, work: impl FnOnce() -> T) -> T {
        let taken = self.taken.lock().unwrap_or_else(PoisonError::into_inner);
        let mut taken = self
            .free
            .wait_while(taken, |taken| *taken >= AT_ONCE)
            .unwrap_or_else(PoisonError::into_inner);
        *taken += 1;
        drop(taken);
        /// Gives the turn back, also if `work` panics.
        struct Back<'a>(&'a Turns);
        impl Drop for Back<'_> {
            fn drop(&mut self) {
                *self.0.taken.lock().unwrap_or_else(PoisonError::into_inner) -= 1;
                self.0.free.notify_one();
            }
        }
        let _back = Back(self);
        work()
    }
}

#[derive(Default)]
struct Inner {
    /// The board asked for last. The user may have moved to another since.
    board: Option<String>,
    shown: bool,
    /// Grows each time the page is shown or hidden.
    turn: u64,
}

/// The page of DuckBord in the panel. Managed by Tauri.
#[derive(Default)]
pub struct Page {
    inner: Mutex<Inner>,
    /// One at a time: two requests to show it must not make it twice.
    making: Mutex<()>,
    turns: Turns,
}

impl Page {
    fn locked(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

fn tell(app: &AppHandle, news: News) {
    let _ = app.emit_to("main", EVENT, news);
}

fn close(app: &AppHandle) {
    app.state::<Page>().locked().shown = false;
    if let Some(webview) = app.get_webview(LABEL) {
        let _ = webview.close();
    }
}

/// Where the page starts: at `board`, or at the list of boards.
fn hash_of(board: Option<&str>) -> String {
    board.map_or_else(|| "#/".to_owned(), |board| format!("#/b/{board}"))
}

/// Whether `url` is of DuckBord's page.
fn is_page(url: &Url) -> bool {
    url.scheme() == "http" && url.host_str() == Some(HOST) && url.port().is_none()
}

/// Opens a link of a card in the browser of the system.
fn open_outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https") && !is_page(url) {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

/// Makes the web view. Never call it from the main thread: it is made there.
fn open(app: &AppHandle, board: Option<&str>, area: Area) -> Result<Webview, String> {
    let window = app
        .get_window("main")
        .ok_or_else(|| "the window is not there".to_owned())?;
    let address = format!("http://{HOST}/{}", hash_of(board));
    let url = Url::parse(&address).map_err(|error| error.to_string())?;
    let on_nav = app.clone();
    let on_window = app.clone();
    let on_save = app.clone();
    let builder = WebviewBuilder::new(LABEL, WebviewUrl::CustomProtocol(url))
        .incognito(true)
        .focused(false)
        .background_color(BACKGROUND)
        // Its own dragging: a file dropped on the page is the page's.
        .disable_drag_drop_handler()
        .on_navigation(move |url| {
            // The button of its cards: a terminal opens here, not another program.
            if let Some(card) = CardLink::parse(url.as_str()) {
                duckbord::work_on(&on_nav, card);
            }
            is_page(url)
        })
        .on_new_window(move |url, _| {
            open_outside(&on_window, &url);
            NewWindowResponse::Deny
        })
        .on_download(move |_, event| {
            if let DownloadEvent::Finished {
                success: true,
                path: Some(path),
                ..
            } = event
            {
                tell(&on_save, News::Saved(path.display().to_string()));
            }
            true
        });
    window
        .add_child(
            with_window_switches(app, builder),
            area.position(),
            area.size(),
        )
        .map_err(|error| error.to_string())
}

/// Shows DuckBord in the panel, at `board` when it is not the one asked for
/// last. DuckBord must be open.
#[tauri::command(async)]
pub fn duckbord_page_show(app: AppHandle, board: Option<String>, area: Area) -> Result<(), String> {
    if board.as_deref().is_some_and(|board| !is_id(board)) {
        return Err("that is not a board".to_owned());
    }
    let page = app.state::<Page>();
    let _one = page.making.lock().unwrap_or_else(PoisonError::into_inner);
    let moved = {
        let mut inner = page.locked();
        inner.shown = true;
        inner.turn += 1;
        std::mem::replace(&mut inner.board, board.clone()) != board
    };
    let webview = match app.get_webview(LABEL) {
        Some(webview) => {
            if moved {
                // An id, checked above: nothing in it can be code.
                let go = format!("location.hash = '{}'", hash_of(board.as_deref()));
                webview.eval(go).map_err(|error| error.to_string())?;
            }
            webview
        }
        None => open(&app, board.as_deref(), area)?,
    };
    webview
        .set_bounds(area.rect())
        .and_then(|()| webview.show())
        .map_err(|error| error.to_string())
}

/// Where the page is, as the UI takes it.
#[derive(Debug, PartialEq, Serialize)]
pub struct Place {
    /// `None` at the list of boards.
    board: Option<String>,
}

/// The place of an address of the page; `None` when it is another screen.
fn place_of(url: &Url) -> Option<Place> {
    if !is_page(url) {
        return None;
    }
    // What follows the `?` is the filter of the board.
    let route = url.fragment().unwrap_or_default().split('?').next()?;
    let board = match route {
        "" | "/" => None,
        _ => Some(route.strip_prefix("/b/").filter(|id| is_id(id))?.to_owned()),
    };
    Some(Place { board })
}

/// The board the user went to in the page itself. `null` when there is no page.
#[tauri::command(async)]
pub fn duckbord_page_at(app: AppHandle) -> Option<Place> {
    let page = app.state::<Page>();
    // Not while it is being sent to another board.
    let _one = page.making.lock().unwrap_or_else(PoisonError::into_inner);
    let place = place_of(&app.get_webview(LABEL)?.url().ok()?)?;
    // It is there already: showing it at this board moves nothing.
    page.locked().board.clone_from(&place.board);
    Some(place)
}

/// Hides it: the panel shows something else, or something is over it.
#[tauri::command(async)]
pub fn duckbord_page_hide(app: AppHandle) {
    let turn = {
        let page = app.state::<Page>();
        let mut inner = page.locked();
        inner.shown = false;
        inner.turn += 1;
        inner.turn
    };
    let Some(webview) = app.get_webview(LABEL) else {
        return;
    };
    let _ = webview.hide();
    thread::spawn(move || {
        thread::sleep(KEPT_HIDDEN);
        let page = app.state::<Page>();
        // Not while it is being shown again.
        let _one = page.making.lock().unwrap_or_else(PoisonError::into_inner);
        let still = page.locked().turn == turn;
        if still {
            close(&app);
        }
    });
}

fn plain(status: u16, text: &str) -> Response<Vec<u8>> {
    let mut response = Response::new(text.as_bytes().to_vec());
    *response.status_mut() = status.try_into().unwrap_or_default();
    response
}

/// DuckBord's answer to one request, as the web view takes it.
fn response_of(answer: &Value) -> Option<Response<Vec<u8>>> {
    let status = u16::try_from(answer["status"].as_u64()?).ok()?;
    let body = match answer["base64"].as_str() {
        Some(bytes) => base64::prelude::BASE64_STANDARD.decode(bytes).ok()?,
        None => answer["text"].as_str().unwrap_or_default().into(),
    };
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, answer["type"].as_str()?)
        .header(header::CACHE_CONTROL, "no-store")
        // Nothing else may load it or show it inside, nor guess what a file is.
        .header("x-content-type-options", "nosniff")
        .header("cross-origin-resource-policy", "same-origin")
        .header(
            "content-security-policy",
            "frame-ancestors 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'",
        )
        .body(body)
        .ok()
}

fn ask(app: &AppHandle, boards: &Boards, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let at = request
        .uri()
        .path_and_query()
        .map_or("/", |path| path.as_str());
    let question = json!({
        "method": request.method().as_str(),
        "path": at,
        "body": String::from_utf8_lossy(request.body()),
    });
    let answer = app.state::<Page>().turns.run(|| boards.page(&question));
    match answer {
        None => {
            close(app);
            tell(app, News::Closed);
            plain(503, "DuckBord is closed")
        }
        Some(Err(why)) => {
            close(app);
            tell(app, News::Refused(why));
            plain(502, "DuckBord did not give its page")
        }
        Some(Ok(answer)) => {
            response_of(&answer).unwrap_or_else(|| plain(502, "DuckBord answered something else"))
        }
    }
}

/// Answers the requests of the page. Every web view of the window could make
/// one, also the pages of the browser of the panel: only this page is heard.
pub fn answer(
    context: UriSchemeContext<'_, Wry>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    if context.webview_label() != LABEL {
        return responder.respond(plain(403, "Only for DuckBord"));
    }
    let app = context.app_handle().clone();
    let boards: Arc<Boards> = app.state::<DuckBord>().boards();
    // It may wait: for a change, or for the user.
    thread::spawn(move || responder.respond(ask(&app, &boards, &request)));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_duckbords_own_page_stays_in_the_panel() {
        let ok = |url: &str| is_page(&Url::parse(url).unwrap());
        assert!(ok("http://duckbord.localhost/"));
        assert!(ok("http://duckbord.localhost/index.html#/b/1"));
        for bad in [
            "https://devkalpha.github.io/DuckBord/",
            "http://duckbord.localhost:8080/",
            "http://duckbord.localhost.example.com/",
            "http://localhost/",
            "https://duckbord.localhost/",
            "file:///C:/x.html",
            "terminal-duck://card/a/1",
        ] {
            assert!(!ok(bad), "{bad}");
        }
    }

    #[test]
    fn answers_travel_as_text_or_as_bytes() {
        let text = response_of(&json!({ "status": 200, "type": "text/css", "text": "a{}" }));
        let text = text.unwrap();
        assert_eq!(
            (text.status().as_u16(), text.body().as_slice()),
            (200, &b"a{}"[..])
        );
        assert_eq!(text.headers()[header::CONTENT_TYPE], "text/css");
        let bytes = response_of(&json!({ "status": 410, "type": "font/woff2", "base64": "AP8=" }));
        assert_eq!(bytes.unwrap().body(), &[0, 255]);
        for bad in [
            json!({}),
            json!({ "status": 99999, "type": "a/b" }),
            json!({ "status": 200, "type": "a\r\nx: y", "text": "" }),
            json!({ "status": 200, "type": "a/b", "base64": "?" }),
        ] {
            assert!(response_of(&bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn asks_for_a_few_things_at_once() {
        use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
        let (turns, now, most) = (Turns::default(), AtomicUsize::new(0), AtomicUsize::new(0));
        thread::scope(|scope| {
            for _ in 0..AT_ONCE * 4 {
                scope.spawn(|| {
                    turns.run(|| {
                        most.fetch_max(now.fetch_add(1, SeqCst) + 1, SeqCst);
                        thread::sleep(Duration::from_millis(5));
                        now.fetch_sub(1, SeqCst);
                    });
                });
            }
        });
        assert!((2..=AT_ONCE).contains(&most.load(SeqCst)));
        assert_eq!(*turns.taken.lock().unwrap(), 0);
    }

    #[test]
    fn knows_the_board_the_page_went_to() {
        let at = |hash: &str| {
            place_of(&Url::parse(&format!("http://duckbord.localhost/{hash}")).unwrap())
        };
        let board = |id: &str| {
            Some(Place {
                board: Some(id.to_owned()),
            })
        };
        assert_eq!(at("#/b/3f2a-1"), board("3f2a-1"));
        assert_eq!(at("index.html#/b/3f2a-1?q=beca"), board("3f2a-1"));
        for list in ["", "#", "#/"] {
            assert_eq!(at(list), Some(Place { board: None }), "{list}");
        }
        for other in ["#/connections", "#/b/", "#/b/../x", "#/b/a/b"] {
            assert_eq!(at(other), None, "{other}");
        }
        assert_eq!(
            place_of(&Url::parse("https://example.com/#/b/1").unwrap()),
            None
        );
    }

    #[test]
    fn starts_at_the_board() {
        assert_eq!(hash_of(Some("3f2a-1")), "#/b/3f2a-1");
        assert_eq!(hash_of(None), "#/");
        assert!(!is_id("x'; alert(1)//"));
    }
}
