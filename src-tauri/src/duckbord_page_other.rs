//! DuckBord's page in the side panel needs a web view inside the window, which
//! works only on Windows for now. Elsewhere the panel lists the cards.

use crate::browser::Area;

/// Nothing to keep where there is no page.
#[derive(Default)]
pub struct Page;

#[tauri::command]
pub fn duckbord_page_show(_board: Option<String>, _area: Area) -> Result<(), String> {
    Err("DuckBord se ve entero en el panel solo en Windows por ahora".to_owned())
}

#[tauri::command]
pub fn duckbord_page_hide() {}
