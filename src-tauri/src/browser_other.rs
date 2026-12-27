//! The browser of the side panel drives the web view of Windows. Elsewhere
//! the panel shows code only, and these commands say why.

use serde::Deserialize;
use term_lang::tr;

fn only_windows() -> &'static str {
    tr!(
        "el navegador del panel funciona solo en Windows por ahora",
        "the browser of the panel works only on Windows for now"
    )
}

/// Nothing to keep where there is no browser.
#[derive(Default)]
pub struct Browser;

/// Where the panel would leave room for the browser.
#[derive(Deserialize)]
pub struct Area {}

#[tauri::command]
pub fn browser_tabs() {}

#[tauri::command]
pub fn browser_new_tab(_text: Option<String>) -> Result<u32, String> {
    Err(only_windows().to_owned())
}

#[tauri::command]
pub fn browser_go(_id: u32, _text: String) -> Result<(), String> {
    Err(only_windows().to_owned())
}

#[tauri::command]
pub fn browser_step(_id: u32, _step: i32) -> Result<(), String> {
    Err(only_windows().to_owned())
}

#[tauri::command]
pub fn browser_close_tab(_id: u32) {}

#[tauri::command]
pub fn browser_view(_shown: bool, _id: Option<u32>) {}

#[tauri::command]
pub fn browser_place(_area: Area) {}

#[tauri::command]
pub fn browser_stop_agent(_id: u32, _stop: bool) {}
