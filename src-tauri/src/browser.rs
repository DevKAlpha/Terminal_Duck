//! The browser of the side panel: tabs that are web views inside the window,
//! placed where the panel leaves room for them, and the hands an agent
//! drives them with.
//!
//! Every tab browses in a private profile: none of the user's accounts,
//! cookies or passwords, and nothing kept after the app closes. A tab only
//! shows web pages (see `term_browser::address`), downloads nothing and
//! opens no windows. Its pages cannot call the app: only the main web view
//! holds a capability.

use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};
use term_lang::{tr, trf};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Rect, Runtime, Url, Webview,
    WebviewBuilder, WebviewUrl,
};
use term_browser::mcp::{self, Action, Reply};
use term_browser::{address, page};

use crate::cdp;

/// Event sent to the UI with every tab, whenever one changes.
const TABS_CHANGED: &str = "browser-tabs";
/// Event that asks the UI to show a tab an agent just opened.
const REVEAL: &str = "browser-reveal";
/// More would be more browsers running than anyone watches.
const MAX_TABS: usize = 12;
/// How long the pointer takes to glide to its target (see `page::POINTER`).
const GLIDE: Duration = Duration::from_millis(380);
/// How long a page may take to load before the agent is told it still is.
const LOAD_LIMIT: Duration = Duration::from_secs(10);
/// Characters of page text an agent reads after an action, and when it asks.
const TEXT_AFTER_ACTION: usize = 4000;
const TEXT_ON_REQUEST: usize = 12000;

/// Where the panel leaves room for the browser, in CSS pixels of the window.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
pub struct Area {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl Area {
    /// The same, for a web view, which is never smaller than a pixel.
    pub fn rect(self) -> Rect {
        Rect {
            position: self.position().into(),
            size: self.size().into(),
        }
    }

    pub fn position(self) -> LogicalPosition<f64> {
        LogicalPosition::new(self.x, self.y)
    }

    pub fn size(self) -> LogicalSize<f64> {
        LogicalSize::new(self.width.max(1.0), self.height.max(1.0))
    }
}

/// Every web view of the window shares one browser process, which runs with
/// the switches of the main one: another one asking for others is refused.
pub fn with_window_switches<R: Runtime>(
    app: &AppHandle<R>,
    builder: WebviewBuilder<R>,
) -> WebviewBuilder<R> {
    let switches = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .and_then(|window| window.additional_browser_args.clone());
    match switches {
        Some(switches) => builder.additional_browser_args(&switches),
        None => builder,
    }
}

/// An agent at work in a tab, as the panel shows it.
#[derive(Debug, Clone, Serialize)]
pub struct AgentMark {
    name: String,
    colour: String,
    /// What it is doing, in a few words.
    doing: String,
    /// The terminal it runs in.
    session: Option<u32>,
}

/// A tab, as the UI sees it.
#[derive(Debug, Clone, Serialize)]
pub struct TabInfo {
    id: u32,
    url: String,
    title: String,
    loading: bool,
    agent: Option<AgentMark>,
    /// The user stopped the agent that had this tab.
    taken: bool,
}

#[derive(Clone, Serialize)]
struct TabsPayload {
    tabs: Vec<TabInfo>,
    active: Option<u32>,
}

struct Tab {
    info: TabInfo,
    /// The conversation driving it, if an agent is.
    owner: Option<u64>,
    /// The conversation the user took it from, to give it back.
    taken_from: Option<u64>,
    /// Where the agent's pointer was last, in CSS pixels of the page.
    pointer: Option<(f64, f64)>,
}

#[derive(Default)]
struct Inner {
    tabs: Vec<Tab>,
    /// The tab the panel shows.
    active: Option<u32>,
    /// Whether the panel shows the browser now.
    shown: bool,
    area: Option<Area>,
    next_id: u32,
    /// Conversations the user stopped.
    stopped: HashSet<u64>,
}

/// The tabs of the browser. Managed by Tauri.
#[derive(Default)]
pub struct Browser {
    inner: Mutex<Inner>,
    /// Whether agents may use the browser: the user turned it on.
    agents_on: AtomicBool,
}

impl Browser {
    fn locked(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn set_agents_on(&self, on: bool) {
        self.agents_on.store(on, Ordering::SeqCst);
    }

    pub fn agents_on(&self) -> bool {
        self.agents_on.load(Ordering::SeqCst)
    }
}

/// The tabs, held for a moment.
fn shared(app: &AppHandle) -> MutexGuard<'_, Inner> {
    app.state::<Browser>().inner().locked()
}

fn label_of(id: u32) -> String {
    format!("browser-{id}")
}

fn id_of(label: &str) -> Option<u32> {
    label.strip_prefix("browser-")?.parse().ok()
}

fn webview_of<R: Runtime>(app: &AppHandle<R>, id: u32) -> Option<Webview<R>> {
    app.get_webview(&label_of(id))
}

/// Tells the UI how the tabs are now.
fn announce(app: &AppHandle) {
    let payload = {
        let inner = shared(app);
        TabsPayload {
            tabs: inner.tabs.iter().map(|tab| tab.info.clone()).collect(),
            active: inner.active,
        }
    };
    let _ = app.emit(TABS_CHANGED, payload);
}

/// Shows the active tab where the panel leaves room, when the panel shows
/// the browser, and hides every other one.
fn place(app: &AppHandle) {
    let plan: Vec<(u32, Option<Area>)> = {
        let inner = shared(app);
        inner
            .tabs
            .iter()
            .map(|tab| {
                let visible = inner.shown && inner.active == Some(tab.info.id);
                (tab.info.id, inner.area.filter(|_| visible))
            })
            .collect()
    };
    for (id, area) in plan {
        let Some(webview) = webview_of(app, id) else {
            continue;
        };
        match area {
            Some(area) => {
                let _ = webview.set_bounds(area.rect());
                let _ = webview.show();
            }
            None => {
                let _ = webview.hide();
            }
        }
    }
}

/// Whether a tab may go to `url`. The pages the app is made of while it is
/// being developed are served from `localhost`: those neither.
fn may_open(url: &Url, _app: &AppHandle) -> bool {
    if !address::is_web(url) {
        return false;
    }
    #[cfg(debug_assertions)]
    if let Some(dev) = &_app.config().build.dev_url {
        if dev.origin() == url.origin() {
            return false;
        }
    }
    true
}

/// Opens a new tab at `url`, driven by `owner` when an agent opens it.
/// Never call it from the main thread: the web view is made there.
fn open_tab(app: &AppHandle, url: Url, owner: Option<(u64, AgentMark)>) -> Result<u32, String> {
    if !may_open(&url, app) {
        return Err("only web pages (http and https) open in this browser".to_owned());
    }
    let window = app
        .get_window("main")
        .ok_or_else(|| "the window is not there".to_owned())?;
    let (id, area, shown) = {
        let mut inner = shared(app);
        if inner.tabs.len() >= MAX_TABS {
            return Err(format!("there are already {MAX_TABS} tabs open"));
        }
        inner.next_id += 1;
        (inner.next_id, inner.area, inner.shown)
    };

    let on_nav = app.clone();
    let on_window = app.clone();
    let on_title = app.clone();
    let on_load = app.clone();
    let builder = WebviewBuilder::new(label_of(id), WebviewUrl::External(url.clone()))
        .incognito(true)
        // The user may be typing in a terminal when an agent opens a tab.
        .focused(false)
        .on_navigation(move |url| may_open(url, &on_nav))
        .on_new_window(move |url, _| {
            // Links that open a window open as a tab of the panel instead,
            // driven by whoever drives the tab they came from.
            let app = on_window.clone();
            thread::spawn(move || {
                let owner = app
                    .state::<Browser>()
                    .locked()
                    .tabs
                    .iter()
                    .find(|tab| tab.info.id == id)
                    .and_then(|tab| Some((tab.owner?, tab.info.agent.clone()?)));
                if open_tab(&app, url, owner).is_ok() {
                    announce(&app);
                    place(&app);
                }
            });
            NewWindowResponse::Deny
        })
        .on_download(|_, _| false)
        .on_document_title_changed(move |webview, title| {
            if let Some(id) = id_of(webview.label()) {
                update(&on_title, id, |tab| {
                    tab.info.title = title.chars().take(200).collect()
                });
            }
        })
        .on_page_load(move |webview, payload| {
            let Some(id) = id_of(webview.label()) else {
                return;
            };
            let url = payload.url().to_string();
            let loading = matches!(payload.event(), PageLoadEvent::Started);
            update(&on_load, id, |tab| {
                tab.info.url = url;
                tab.info.loading = loading;
            });
        });

    // A tab the panel does not show yet is made small and hidden.
    let (position, size) = match area.filter(|_| shown) {
        Some(area) => (area.position(), area.size()),
        None => (LogicalPosition::new(0.0, 0.0), LogicalSize::new(1.0, 1.0)),
    };
    window
        .add_child(with_window_switches(app, builder), position, size)
        .map_err(|error| error.to_string())?;

    {
        let mut inner = shared(app);
        let (owner, agent) =
            owner.map_or((None, None), |(owner, agent)| (Some(owner), Some(agent)));
        inner.tabs.push(Tab {
            info: TabInfo {
                id,
                url: url.to_string(),
                title: String::new(),
                loading: true,
                agent,
                taken: false,
            },
            owner,
            taken_from: None,
            pointer: None,
        });
        inner.active = Some(id);
    }
    Ok(id)
}

/// Changes tab `id` and tells the UI.
fn update(app: &AppHandle, id: u32, change: impl FnOnce(&mut Tab)) {
    let changed = {
        let mut inner = shared(app);
        inner
            .tabs
            .iter_mut()
            .find(|tab| tab.info.id == id)
            .map(change)
            .is_some()
    };
    if changed {
        announce(app);
    }
}

// ---- What the panel asks for ----

#[tauri::command]
pub fn browser_tabs(app: AppHandle) {
    announce(&app);
}

/// A new tab, empty or at what the user typed.
#[tauri::command(async)]
pub fn browser_new_tab(app: AppHandle, text: Option<String>) -> Result<u32, String> {
    let target = text
        .as_deref()
        .and_then(address::address_or_search)
        .unwrap_or_else(|| address::BLANK.to_owned());
    let url = Url::parse(&target).map_err(|error| error.to_string())?;
    let id = open_tab(&app, url, None)?;
    announce(&app);
    place(&app);
    Ok(id)
}

/// What the user typed in the address bar of tab `id`.
#[tauri::command(async)]
pub fn browser_go(app: AppHandle, id: u32, text: String) -> Result<(), String> {
    let target = address::address_or_search(&text)
        .ok_or_else(|| "only web pages (http and https) open in this browser".to_owned())?;
    let url = Url::parse(&target).map_err(|error| error.to_string())?;
    let webview = webview_of(&app, id).ok_or_else(|| "the tab is gone".to_owned())?;
    webview.navigate(url).map_err(|error| error.to_string())
}

/// Back (`-1`) or forward (`1`) in tab `id`, or the same page again (`0`).
#[tauri::command(async)]
pub fn browser_step(app: AppHandle, id: u32, step: i32) -> Result<(), String> {
    let webview = webview_of(&app, id).ok_or_else(|| "the tab is gone".to_owned())?;
    let result = match step {
        0 => webview.reload(),
        s if s < 0 => webview.eval("history.back()"),
        _ => webview.eval("history.forward()"),
    };
    result.map_err(|error| error.to_string())
}

#[tauri::command(async)]
pub fn browser_close_tab(app: AppHandle, id: u32) {
    {
        let mut inner = shared(&app);
        let Some(index) = inner.tabs.iter().position(|tab| tab.info.id == id) else {
            return;
        };
        inner.tabs.remove(index);
        if inner.active == Some(id) {
            let next = index.min(inner.tabs.len().saturating_sub(1));
            inner.active = inner.tabs.get(next).map(|tab| tab.info.id);
        }
    }
    if let Some(webview) = webview_of(&app, id) {
        let _ = webview.close();
    }
    announce(&app);
    place(&app);
}

/// Which tab the panel shows, if it shows the browser at all.
#[tauri::command(async)]
pub fn browser_view(app: AppHandle, shown: bool, id: Option<u32>) {
    {
        let mut inner = shared(&app);
        inner.shown = shown;
        if let Some(id) = id.filter(|id| inner.tabs.iter().any(|tab| tab.info.id == *id)) {
            inner.active = Some(id);
        }
    }
    announce(&app);
    place(&app);
}

/// Where the panel leaves room for the browser now.
#[tauri::command(async)]
pub fn browser_place(app: AppHandle, area: Area) {
    let changed = {
        let mut inner = shared(&app);
        let changed = inner.area != Some(area);
        inner.area = Some(area);
        changed
    };
    if changed {
        place(&app);
    }
}

/// The user stops the agent that drives tab `id`, or lets it go on.
#[tauri::command(async)]
pub fn browser_stop_agent(app: AppHandle, id: u32, stop: bool) {
    {
        let mut inner = shared(&app);
        let Some(index) = inner.tabs.iter().position(|tab| tab.info.id == id) else {
            return;
        };
        let tab = &mut inner.tabs[index];
        let conversation = if stop {
            let owner = tab.owner.take();
            tab.taken_from = owner.or(tab.taken_from);
            tab.info.taken = owner.is_some() || tab.info.taken;
            owner
        } else {
            tab.owner = tab.taken_from.take();
            tab.info.taken = false;
            tab.owner
        };
        if let Some(conversation) = conversation {
            if stop {
                inner.stopped.insert(conversation);
            } else {
                inner.stopped.remove(&conversation);
            }
        }
    }
    announce(&app);
}

// ---- What an agent asks for ----

/// The browser as one agent's conversation drives it.
pub struct Hands {
    app: AppHandle,
    conversation: u64,
    /// The terminal the agent runs in.
    session: Option<u32>,
    /// The tab it works in.
    tab: Option<u32>,
}

impl Hands {
    pub fn new(app: AppHandle, conversation: u64, session: Option<u32>) -> Self {
        Self {
            app,
            conversation,
            session,
            tab: None,
        }
    }

    fn browser(&self) -> tauri::State<'_, Browser> {
        self.app.state::<Browser>()
    }

    /// The agent's tab, while it still may drive it.
    fn my_tab(&mut self) -> Result<(u32, Webview), String> {
        let id = self
            .tab
            .ok_or("You have no tab open. Open one with browser_open first.")?;
        let owner = self
            .browser()
            .locked()
            .tabs
            .iter()
            .find(|tab| tab.info.id == id)
            .map(|tab| tab.owner);
        match owner {
            None => {
                self.tab = None;
                Err("The user closed your tab. Open a new one with browser_open if you still need it.".into())
            }
            Some(owner) if owner != Some(self.conversation) => Err(
                "The user took over your tab and stopped you. Ask them before using the browser again."
                    .into(),
            ),
            Some(_) => {
                let webview = webview_of(&self.app, id).ok_or("Your tab is gone.")?;
                Ok((id, webview))
            }
        }
    }

    /// Says what the agent is doing, on its tab in the panel.
    fn doing(&self, id: u32, name: &str, colour: &str, doing: String) {
        let session = self.session;
        update(&self.app, id, |tab| {
            tab.info.agent = Some(AgentMark {
                name: name.to_owned(),
                colour: colour.to_owned(),
                doing,
                session,
            });
        });
    }

    fn run(&mut self, action: Action, name: &str, colour: &str) -> Result<Reply, String> {
        if shared(&self.app).stopped.contains(&self.conversation) {
            return Err(
                "The user stopped you from using the browser. Ask them before trying again.".into(),
            );
        }
        let mark = || AgentMark {
            name: name.to_owned(),
            colour: colour.to_owned(),
            doing: String::new(),
            session: self.session,
        };
        match action {
            Action::Open { url } => {
                let url = web_url(&url)?;
                let doing = trf!(
                    "Abre {}",
                    "Opens {}",
                    url.host_str().unwrap_or(tr!("una página", "a page"))
                );
                let id = open_tab(&self.app, url, Some((self.conversation, mark())))
                    .map_err(|error| format!("The tab did not open: {error}."))?;
                self.tab = Some(id);
                self.doing(id, name, colour, doing);
                let _ = self.app.emit(REVEAL, id);
                place(&self.app);
                let webview = webview_of(&self.app, id).ok_or("The tab did not open.")?;
                self.settle(id, &webview, name, colour);
                self.read(&webview, TEXT_ON_REQUEST)
            }
            Action::Navigate { url } => {
                if self.tab.is_none() {
                    return self.run(Action::Open { url }, name, colour);
                }
                let (id, webview) = self.my_tab()?;
                let url = web_url(&url)?;
                self.doing(
                    id,
                    name,
                    colour,
                    trf!(
                        "Abre {}",
                        "Opens {}",
                        url.host_str().unwrap_or(tr!("una página", "a page"))
                    ),
                );
                webview.navigate(url).map_err(|error| error.to_string())?;
                self.settle(id, &webview, name, colour);
                self.read(&webview, TEXT_ON_REQUEST)
            }
            Action::Snapshot => {
                let (id, webview) = self.my_tab()?;
                self.doing(
                    id,
                    name,
                    colour,
                    tr!("Lee la página", "Reads the page").into(),
                );
                self.read(&webview, TEXT_ON_REQUEST)
            }
            Action::Click { target } => {
                let (id, webview) = self.my_tab()?;
                let found = self.find(&webview, &target, false)?;
                self.doing(
                    id,
                    name,
                    colour,
                    trf!("Hace clic en «{}»", "Clicks «{}»", found.name),
                );
                self.point(id, &webview, found.x, found.y, name, colour, true)?;
                click(&webview, found.x, found.y)?;
                self.settle(id, &webview, name, colour);
                let page = self.read(&webview, TEXT_AFTER_ACTION)?;
                Ok(prefixed(format!("Clicked {target}.\n\n"), page))
            }
            Action::Type {
                target,
                text,
                submit,
            } => {
                let (id, webview) = self.my_tab()?;
                let found = self.find(&webview, &target, false)?;
                self.doing(
                    id,
                    name,
                    colour,
                    trf!("Escribe en «{}»", "Types in «{}»", found.name),
                );
                self.point(id, &webview, found.x, found.y, name, colour, true)?;
                click(&webview, found.x, found.y)?;
                // Selected, so the text replaces what the field held.
                self.find(&webview, &target, true)?;
                cdp::call(&webview, "Input.insertText", &json!({ "text": text }))?;
                if submit {
                    press(&webview, &page::key("Enter").ok_or("no Enter key")?)?;
                }
                self.settle(id, &webview, name, colour);
                let page = self.read(&webview, TEXT_AFTER_ACTION)?;
                Ok(prefixed(format!("Typed into {target}.\n\n"), page))
            }
            Action::PressKey { key } => {
                let (id, webview) = self.my_tab()?;
                let pressed =
                    page::key(&key).ok_or_else(|| format!("There is no key called {key}."))?;
                self.doing(
                    id,
                    name,
                    colour,
                    trf!("Pulsa {}", "Presses {}", pressed.key.trim()),
                );
                press(&webview, &pressed)?;
                self.settle(id, &webview, name, colour);
                let page = self.read(&webview, TEXT_AFTER_ACTION)?;
                Ok(prefixed(format!("Pressed {key}.\n\n"), page))
            }
            Action::Scroll { down, pages } => {
                let (id, webview) = self.my_tab()?;
                let doing = if down {
                    tr!("Baja por la página", "Scrolls down the page")
                } else {
                    tr!("Sube por la página", "Scrolls up the page")
                };
                self.doing(id, name, colour, doing.into());
                let moved = cdp::evaluate(
                    &webview,
                    &page::call(page::SCROLL, &json!({ "down": down, "pages": pages })),
                )?;
                let note = match (moved["moved"].as_bool(), moved["bottom"].as_bool()) {
                    (Some(false), _) => "The page did not move: it is at its end.\n\n",
                    (_, Some(true)) => "Scrolled. This is the bottom of the page.\n\n",
                    _ => "Scrolled.\n\n",
                };
                let page = self.read(&webview, TEXT_AFTER_ACTION)?;
                Ok(prefixed(note.to_owned(), page))
            }
            Action::Screenshot => {
                let (id, webview) = self.my_tab()?;
                self.doing(
                    id,
                    name,
                    colour,
                    tr!("Mira la página", "Looks at the page").into(),
                );
                let shot = cdp::call(
                    &webview,
                    "Page.captureScreenshot",
                    &json!({ "format": "jpeg", "quality": 70 }),
                )?;
                let data = shot["data"]
                    .as_str()
                    .ok_or("The picture could not be taken.")?;
                Ok(Reply::Picture {
                    text: "What the tab shows now.".into(),
                    jpeg_base64: data.to_owned(),
                })
            }
            Action::Back => {
                let (id, webview) = self.my_tab()?;
                let history = cdp::call(&webview, "Page.getNavigationHistory", &json!({}))?;
                let index = history["currentIndex"].as_u64().unwrap_or(0) as usize;
                let entry = index
                    .checked_sub(1)
                    .and_then(|before| history["entries"].get(before))
                    .ok_or("There is no page before this one.")?;
                self.doing(id, name, colour, tr!("Vuelve atrás", "Goes back").into());
                cdp::call(
                    &webview,
                    "Page.navigateToHistoryEntry",
                    &json!({ "entryId": entry["id"] }),
                )?;
                self.settle(id, &webview, name, colour);
                self.read(&webview, TEXT_ON_REQUEST)
            }
            Action::Wait { seconds } => {
                let (id, webview) = self.my_tab()?;
                self.doing(
                    id,
                    name,
                    colour,
                    tr!("Espera a la página", "Waits for the page").into(),
                );
                thread::sleep(Duration::from_secs_f64(seconds));
                self.settle(id, &webview, name, colour);
                self.read(&webview, TEXT_ON_REQUEST)
            }
        }
    }

    /// Element `target` of the last snapshot, brought into view.
    fn find(&self, webview: &Webview, target: &str, select: bool) -> Result<Found, String> {
        let found = cdp::evaluate(
            webview,
            &page::call(page::TARGET, &json!({ "ref": target, "select": select })),
        )?;
        if found["found"].as_bool() != Some(true) {
            return Err(format!(
                "There is no {target} on the page now. Read it again with browser_snapshot."
            ));
        }
        Ok(Found {
            x: found["x"].as_f64().unwrap_or_default(),
            y: found["y"].as_f64().unwrap_or_default(),
            name: found["name"].as_str().unwrap_or_default().to_owned(),
        })
    }

    /// Moves the agent's pointer to `x`, `y` and waits for it to get there.
    #[allow(clippy::too_many_arguments)]
    fn point(
        &self,
        id: u32,
        webview: &Webview,
        x: f64,
        y: f64,
        name: &str,
        colour: &str,
        click: bool,
    ) -> Result<(), String> {
        let (from, area) = {
            let inner = shared(&self.app);
            let from = inner
                .tabs
                .iter()
                .find(|tab| tab.info.id == id)
                .and_then(|tab| tab.pointer);
            (from, inner.area)
        };
        let (from_x, from_y) = from.unwrap_or_else(|| {
            area.map_or((40.0, 40.0), |area| (area.width / 2.0, area.height / 2.0))
        });
        cdp::evaluate(
            webview,
            &page::call(
                page::POINTER,
                &json!({ "x": x, "y": y, "fromX": from_x, "fromY": from_y, "name": name, "colour": colour, "click": click }),
            ),
        )?;
        update(&self.app, id, |tab| tab.pointer = Some((x, y)));
        thread::sleep(GLIDE);
        Ok(())
    }

    /// Waits for the page to load, if it started to, and puts the pointer
    /// back where it was on a new page.
    fn settle(&self, id: u32, webview: &Webview, name: &str, colour: &str) {
        thread::sleep(Duration::from_millis(400));
        let started = Instant::now();
        while started.elapsed() < LOAD_LIMIT {
            let loading = self
                .browser()
                .locked()
                .tabs
                .iter()
                .find(|tab| tab.info.id == id)
                .is_some_and(|tab| tab.info.loading);
            let ready = cdp::evaluate(webview, &page::call(page::STATE, &Value::Null))
                .ok()
                .and_then(|state| state["ready"].as_str().map(str::to_owned));
            if !loading && ready.as_deref() == Some("complete") {
                break;
            }
            thread::sleep(Duration::from_millis(150));
        }
        let last = self
            .browser()
            .locked()
            .tabs
            .iter()
            .find(|tab| tab.info.id == id)
            .and_then(|tab| tab.pointer);
        if let Some((x, y)) = last {
            let _ = cdp::evaluate(
                webview,
                &page::call(
                    page::POINTER,
                    &json!({ "x": x, "y": y, "fromX": x, "fromY": y, "name": name, "colour": colour, "click": false }),
                ),
            );
        }
    }

    /// The page, as the agent reads it.
    fn read(&self, webview: &Webview, max_text: usize) -> Result<Reply, String> {
        let snapshot = cdp::evaluate(webview, &page::call(page::SNAPSHOT, &json!(max_text)))?;
        Ok(Reply::Text(page::describe(&snapshot)))
    }
}

impl mcp::Browser for Hands {
    fn act(&mut self, action: Action, agent: &str) -> Reply {
        if !self.browser().agents_on() {
            return Reply::Failed("The browser for agents was turned off in Terminal_Duck.".into());
        }
        let (name, colour) = mcp::agent_look(agent);
        match self.run(action, &name, colour) {
            Ok(reply) => reply,
            Err(problem) => Reply::Failed(problem),
        }
    }
}

struct Found {
    x: f64,
    y: f64,
    name: String,
}

fn web_url(text: &str) -> Result<Url, String> {
    address::web_address(text)
        .and_then(|address| Url::parse(&address).ok())
        .ok_or_else(|| format!("{text} is not a web address. Only http and https pages open."))
}

fn prefixed(note: String, reply: Reply) -> Reply {
    match reply {
        Reply::Text(text) => Reply::Text(note + &text),
        other => other,
    }
}

/// A left click at `x`, `y`, as a person's.
fn click(webview: &Webview, x: f64, y: f64) -> Result<(), String> {
    for (kind, buttons) in [("mouseMoved", 0), ("mousePressed", 1), ("mouseReleased", 0)] {
        let mut event = json!({ "type": kind, "x": x, "y": y, "buttons": buttons });
        if kind != "mouseMoved" {
            event["button"] = json!("left");
            event["clickCount"] = json!(1);
        }
        cdp::call(webview, "Input.dispatchMouseEvent", &event)?;
    }
    Ok(())
}

/// One key, down and up.
fn press(webview: &Webview, key: &page::Key) -> Result<(), String> {
    let mut down = json!({
        "type": "keyDown",
        "key": key.key,
        "code": key.code,
        "windowsVirtualKeyCode": key.virtual_key,
        "nativeVirtualKeyCode": key.virtual_key,
    });
    if let Some(text) = &key.text {
        down["text"] = json!(text);
    }
    cdp::call(webview, "Input.dispatchKeyEvent", &down)?;
    cdp::call(
        webview,
        "Input.dispatchKeyEvent",
        &json!({ "type": "keyUp", "key": key.key, "code": key.code, "windowsVirtualKeyCode": key.virtual_key }),
    )?;
    Ok(())
}
