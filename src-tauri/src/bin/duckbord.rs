//! `duckbord`: the boards of DuckBord from any terminal, and the MCP server
//! AI agents start. It is a program of its own because `terminal-duck` is a
//! window, with no input or output; and it works with the window closed.
//!
//! Everything it does is in <https://github.com/DevKAlpha/DuckBord_MCP>.

use std::process::ExitCode;

use term_config::{Config, Lang};

fn main() -> ExitCode {
    duckbord_mcp::system::keep_handles();
    // It speaks to people in the language picked in the terminal. DUCKBORD_LANG
    // wins over it, and without either DuckBord_MCP takes the system's.
    if std::env::var_os("DUCKBORD_LANG").is_none() {
        if let Some(lang) = picked_language() {
            duckbord_mcp::lang::set_english(lang == Lang::En);
        }
    }
    duckbord_mcp::cli::run(std::env::args().skip(1).collect())
}

/// The language of the configuration file of the terminal, if it says one.
fn picked_language() -> Option<Lang> {
    let text = std::fs::read_to_string(term_config::default_path()?).ok()?;
    Config::parse(&text).ok()?.language
}
