//! DuckBord's page in the side panel needs a web view inside the window, which
//! works only on Windows for now. Elsewhere the panel lists the cards.

use crate::browser::Area;

/// Nothing to keep where there is no page.
#[derive(Default)]
pub struct Page;

#[tauri::command]
pub fn duckbord_page_show(_board: Option<String>, _area: Area) -> Result<(), String> {
    Err(term_lang::tr!(
        "DuckBord se ve entero en el panel solo en Windows por ahora",
        "The whole of DuckBord shows in the panel only on Windows for now"
    )
    .to_owned())
}

#[tauri::command]
pub fn duckbord_page_hide() {}

/// There is no page to be anywhere.
#[tauri::command]
pub fn duckbord_page_at() -> Option<()> {
    None
}
