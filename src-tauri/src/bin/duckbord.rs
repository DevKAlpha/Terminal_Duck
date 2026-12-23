//! `duckbord`: the boards of DuckBord from any terminal, and the MCP server
//! AI agents start. It is a program of its own because `terminal-duck` is a
//! window, with no input or output; and it works with the window closed.
//!
//! Everything it does is in <https://github.com/DevKAlpha/DuckBord_MCP>.

use std::process::ExitCode;

fn main() -> ExitCode {
    duckbord_mcp::system::keep_handles();
    duckbord_mcp::cli::run(std::env::args().skip(1).collect())
}
