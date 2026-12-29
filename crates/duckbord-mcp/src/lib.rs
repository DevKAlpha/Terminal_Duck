//! DuckBord for AI agents and terminals.
//!
//! DuckBord itself does the work: this program carries what an agent asks to
//! the DuckBord app of the same person on the same computer, or to DuckBord
//! open in their browser, and takes care of what needs the disk (backups).
//!
//! See SECURITY.md for who is trusted with what.

pub mod backup;
pub mod catalog;
pub mod cli;
pub mod config;
pub mod desktop;
pub mod handshake;
pub mod hub;
pub mod lang;
pub mod link;
pub mod paths;
pub mod project;
pub mod protocol;
pub mod server;
pub mod system;
pub mod web;
