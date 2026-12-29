//! The live view of BrowserSkynnet, a browser of its own that agents drive
//! in the background (https://github.com/DevKAlpha/BrowserSkynnet_MCP).
//!
//! It is another program, which runs only while some agent browses. This
//! app never starts it: it looks for its pipe now and then and, once there,
//! hears which tabs the agents have and what they do. The frames of a tab
//! come only while the panel shows it. Nothing here opens the panel or takes
//! the user anywhere.
//!
//! What goes through the pipe is described in `src/view.rs` of that
//! program.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde_json::{json, Value};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::windows::named_pipe::{ClientOptions, NamedPipeClient};
use tokio::sync::mpsc;

/// Event sent to the UI with every tab, whenever one changes.
const TABS_CHANGED: &str = "skynnet-tabs";
/// Event sent to the UI with what the agents just did.
const STEPS_TAKEN: &str = "skynnet-steps";
/// Event sent to the UI when an agent's pointer moves.
const POINTER_MOVED: &str = "skynnet-pointer";
/// The version of the view this app understands.
const PROTOCOL: u64 = 1;
/// The kinds of packet.
const JSON: u8 = 1;
const FRAME: u8 = 2;
/// The longest packet taken: a frame is a tenth of this.
const MAX_PACKET: u32 = 16 * 1024 * 1024;
/// How often its pipe is looked for while it does not run.
const LOOK_EVERY: Duration = Duration::from_secs(2);
/// The steps kept for a UI that loads after they came.
const STEPS_KEPT: usize = 60;

/// What the link and the commands share. Managed by Tauri.
#[derive(Default)]
pub struct Skynnet {
    inner: Mutex<Inner>,
}

#[derive(Default)]
struct Inner {
    /// Where what the user asks goes, while the link is up.
    orders: Option<mpsc::UnboundedSender<Value>>,
    /// The tabs, as the UI was told last.
    tabs: Value,
    /// What the agents did last, oldest first.
    steps: Vec<Value>,
    /// Where the frames go: the panel shows a tab.
    frames: Option<(u32, Channel<InvokeResponseBody>)>,
}

impl Skynnet {
    fn locked(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn order(&self, order: Value) {
        if let Some(orders) = &self.locked().orders {
            let _ = orders.send(order);
        }
    }
}

/// The program, where its own installer leaves it.
pub fn installed() -> Option<PathBuf> {
    let exe = dirs::data_local_dir()?
        .join("BrowserSkynnet")
        .join("bin")
        .join("browser-skynnet.exe");
    exe.is_file().then_some(exe)
}

/// Looks for the program for as long as the app runs, and hears it.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let Ok(sid) = crate::bridge::user_sid() else {
            return;
        };
        let pipe = format!(r"\\.\pipe\browser-skynnet-{sid}");
        loop {
            if let Ok(link) = ClientOptions::new().open(&pipe) {
                let _ = hear(&app, link).await;
                let state = app.state::<Skynnet>();
                state.locked().orders = None;
                tell(&app, json!([]));
            }
            tokio::time::sleep(LOOK_EVERY).await;
        }
    });
}

/// Tells the UI how the tabs are now.
fn tell(app: &AppHandle, tabs: Value) {
    app.state::<Skynnet>().locked().tabs = tabs.clone();
    let _ = app.emit(TABS_CHANGED, tabs);
}

/// Follows the program until it ends, or says something that is not what
/// this app understands.
async fn hear(app: &AppHandle, link: NamedPipeClient) -> std::io::Result<()> {
    let (reader, mut writer) = tokio::io::split(link);
    let mut reader = BufReader::new(reader);
    writer.write_all(b"{\"link\":\"view\"}\n").await?;
    writer.flush().await?;
    let mut hello = String::new();
    (&mut reader).take(4096).read_line(&mut hello).await?;
    let version = serde_json::from_str::<Value>(&hello)
        .ok()
        .and_then(|hello| hello["view"].as_u64());
    if version != Some(PROTOCOL) {
        // Another version: asked again much later, not every two seconds.
        tokio::time::sleep(LOOK_EVERY * 30).await;
        return Ok(());
    }

    let (orders, mut asked) = mpsc::unbounded_channel::<Value>();
    {
        let state = app.state::<Skynnet>();
        let mut inner = state.locked();
        // The panel was already waiting for a tab: it is asked for again.
        if let Some((tab, _)) = &inner.frames {
            let _ = orders.send(json!({ "do": "watch", "tab": tab }));
        }
        inner.orders = Some(orders);
    }
    let writing = tauri::async_runtime::spawn(async move {
        while let Some(order) = asked.recv().await {
            let line = format!("{order}\n");
            if writer.write_all(line.as_bytes()).await.is_err() || writer.flush().await.is_err() {
                break;
            }
        }
    });

    let mut terminals = HashMap::new();
    let ended = loop {
        let (kind, packet) = match read_packet(&mut reader).await {
            Ok(packet) => packet,
            Err(error) => break Err(error),
        };
        match kind {
            JSON => {
                let Ok(mut said) = serde_json::from_slice::<Value>(&packet) else {
                    continue;
                };
                if said.get("tabs").is_some() {
                    place(&mut said["tabs"], |process| {
                        *terminals
                            .entry(process)
                            .or_insert_with(|| crate::bridge::terminal_of(app, process))
                    });
                    tell(app, said["tabs"].take());
                } else if said.get("steps").is_some() {
                    place(&mut said["steps"], |process| {
                        *terminals
                            .entry(process)
                            .or_insert_with(|| crate::bridge::terminal_of(app, process))
                    });
                    let steps = said["steps"].take();
                    keep_steps(&mut app.state::<Skynnet>().locked().steps, &steps);
                    let _ = app.emit(STEPS_TAKEN, steps);
                } else if let Some(pointer) = said.get_mut("pointer") {
                    let _ = app.emit(POINTER_MOVED, pointer.take());
                }
            }
            FRAME => {
                let state = app.state::<Skynnet>();
                let inner = state.locked();
                if let Some((tab, frames)) = &inner.frames {
                    // One of the tab before, still on its way, is not shown.
                    if packet.get(..4) == Some(tab.to_le_bytes().as_slice()) {
                        let _ = frames.send(InvokeResponseBody::Raw(packet));
                    }
                }
            }
            _ => {}
        }
    };
    writing.abort();
    ended
}

/// The next packet: its kind, and what it holds.
async fn read_packet(
    reader: &mut (impl tokio::io::AsyncRead + Unpin),
) -> std::io::Result<(u8, Vec<u8>)> {
    let kind = reader.read_u8().await?;
    let length = reader.read_u32_le().await?;
    if length > MAX_PACKET {
        return Err(std::io::ErrorKind::InvalidData.into());
    }
    let mut packet = vec![0; length as usize];
    reader.read_exact(&mut packet).await?;
    Ok((kind, packet))
}

/// Says in which terminal of this app the agent of each tab, or of each
/// step, runs, if in one.
fn place(tabs: &mut Value, mut terminal: impl FnMut(u32) -> Option<u32>) {
    for tab in tabs.as_array_mut().into_iter().flatten() {
        let process = tab["agent"]["process"].as_u64().unwrap_or_default();
        let session = u32::try_from(process).ok().and_then(&mut terminal);
        tab["agent"]["session"] = json!(session);
    }
}

/// Adds `news` to `steps`, and forgets the oldest ones over the limit.
fn keep_steps(steps: &mut Vec<Value>, news: &Value) {
    steps.extend(news.as_array().into_iter().flatten().cloned());
    let over = steps.len().saturating_sub(STEPS_KEPT);
    steps.drain(..over);
}

// ---- What the panel asks for ----

/// The tabs, and what the agents did, come through their events, as when
/// they change. The UI tells apart the steps it knows.
#[tauri::command]
pub fn skynnet_tabs(app: AppHandle, state: State<'_, Skynnet>) {
    let (tabs, steps) = {
        let inner = state.locked();
        (inner.tabs.clone(), inner.steps.clone())
    };
    if tabs.is_array() {
        let _ = app.emit(TABS_CHANGED, tabs);
    }
    if !steps.is_empty() {
        let _ = app.emit(STEPS_TAKEN, steps);
    }
}

/// The panel shows tab `id`: its frames go through `on_frame`.
#[tauri::command]
pub fn skynnet_watch(state: State<'_, Skynnet>, id: u32, on_frame: Channel<InvokeResponseBody>) {
    state.locked().frames = Some((id, on_frame));
    state.order(json!({ "do": "watch", "tab": id }));
}

/// The panel no longer shows what goes through `channel`: no more frames are
/// made, unless it shows another tab already.
#[tauri::command]
pub fn skynnet_unwatch(state: State<'_, Skynnet>, channel: u32) {
    let ended = state
        .locked()
        .frames
        .take_if(|(_, frames)| frames.id() == channel);
    if ended.is_some() {
        state.order(json!({ "do": "unwatch" }));
    }
}

/// The user stops the agent of tab `id`, or lets it go on.
#[tauri::command]
pub fn skynnet_stop_agent(state: State<'_, Skynnet>, id: u32, stop: bool) {
    state.order(json!({ "do": if stop { "stop" } else { "resume" }, "tab": id }));
}

#[tauri::command]
pub fn skynnet_close_tab(state: State<'_, Skynnet>, id: u32) {
    state.order(json!({ "do": "close", "tab": id }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_tab_says_its_terminal() {
        let mut tabs = json!([
            { "id": 1, "agent": { "name": "Codex", "process": 40 } },
            { "id": 2, "agent": { "name": "Codex", "process": 41 } },
            { "id": 3, "agent": {} },
        ]);
        place(&mut tabs, |process| (process == 40).then_some(7));
        assert_eq!(tabs[0]["agent"]["session"], 7);
        assert_eq!(tabs[1]["agent"]["session"], Value::Null);
        assert_eq!(tabs[2]["agent"]["session"], Value::Null);
        // Something else than a list is left as it is.
        let mut other = json!("x");
        place(&mut other, |_| None);
        assert_eq!(other, "x");
    }

    #[test]
    fn only_the_last_steps_are_kept() {
        let mut steps = Vec::new();
        let news: Vec<_> = (0..STEPS_KEPT + 3).map(|number| json!(number)).collect();
        keep_steps(&mut steps, &json!(news));
        keep_steps(&mut steps, &json!("not a list"));
        keep_steps(&mut steps, &json!([99]));
        assert_eq!(steps.len(), STEPS_KEPT);
        assert_eq!(steps.first(), Some(&json!(4)));
        assert_eq!(steps.last(), Some(&json!(99)));
    }

    #[test]
    fn packets_are_read_whole_or_not_at_all() {
        tauri::async_runtime::block_on(async {
            let bytes: &[u8] = &[1, 2, 0, 0, 0, b'[', b']', 2, 9, 0, 0, 0, 1];
            let mut reader = bytes;
            assert_eq!(
                read_packet(&mut reader).await.unwrap(),
                (JSON, b"[]".to_vec())
            );
            assert!(read_packet(&mut reader).await.is_err());
            let mut huge: &[u8] = &[2, 255, 255, 255, 255];
            assert!(read_packet(&mut huge).await.is_err());
        });
    }
}
