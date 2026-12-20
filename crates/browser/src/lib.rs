//! The browser of the side panel, as AI agents see it.
//!
//! An agent that runs in a terminal of the app gets a browser it can drive
//! through the Model Context Protocol (MCP): it opens pages, reads them,
//! clicks and types, and the user watches it happen in the side panel, with
//! the agent's own pointer. Agents that have no browser of their own (Claude
//! Code, Gemini CLI, OpenCode, GitHub Copilot CLI) get one this way.
//!
//! This crate holds what can be decided without a window, so it can be
//! tested: which addresses may open (`address`), the tools and the JSON-RPC
//! exchange (`mcp`), the scripts run in a page and the keys that can be
//! pressed (`page`), and the lines added to each agent's configuration
//! (`agents`). The app drives the browser itself.

pub mod address;
pub mod agents;
pub mod mcp;
pub mod page;

/// The name the browser has among an agent's MCP servers.
pub const SERVER_NAME: &str = "terminal-duck-browser";

/// The argument that starts the app as the link between an agent and the
/// browser, instead of opening a window.
pub const RELAY_ARG: &str = "--browser-mcp";
