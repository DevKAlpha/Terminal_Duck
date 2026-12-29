//! BrowserSkynnet works only on Windows for now: elsewhere there is nothing
//! to show, and these commands do nothing.

use tauri::ipc::{Channel, InvokeResponseBody};

/// Nothing to keep where there is no such browser.
#[derive(Default)]
pub struct Skynnet;

#[tauri::command]
pub fn skynnet_tabs() {}

#[tauri::command]
pub fn skynnet_watch(_id: u32, _on_frame: Channel<InvokeResponseBody>) {}

#[tauri::command]
pub fn skynnet_unwatch(_channel: u32) {}

#[tauri::command]
pub fn skynnet_stop_agent(_id: u32, _stop: bool) {}

#[tauri::command]
pub fn skynnet_close_tab(_id: u32) {}
