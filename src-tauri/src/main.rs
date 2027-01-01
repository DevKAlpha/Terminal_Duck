//! Desktop shell of the terminal.
//!
//! This crate only wires things together: it owns the window, exposes the
//! core crates to the UI as IPC commands and forwards their events. Logic
//! belongs in `crates/`, where it can be tested without a window.

// No console window behind the app on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agent_setup;
mod attention;
mod autopilot;
#[cfg(windows)]
mod bridge;
#[cfg_attr(not(windows), path = "browser_other.rs")]
mod browser;
#[cfg(windows)]
mod cdp;
mod code;
mod commands;
mod diagnostics;
mod duckbord;
#[cfg_attr(not(windows), path = "duckbord_page_other.rs")]
mod duckbord_page;
mod extensions;
mod internet;
mod lang;
mod relay;
mod session;
#[cfg_attr(not(windows), path = "skynnet_other.rs")]
mod skynnet;
mod skynnet_update;
mod state;
mod team;
mod updates;

use tauri::RunEvent;

/// Variables that tell the web view of Windows to start with other
/// switches, another browser program or another profile folder. One of the
/// switches opens a debugging port, and whoever connects to it controls
/// this window, which can start shells.
#[cfg(all(windows, not(debug_assertions)))]
const WEB_VIEW_OVERRIDES: [&str; 4] = [
    "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
    "WEBVIEW2_BROWSER_EXECUTABLE_FOLDER",
    "WEBVIEW2_USER_DATA_FOLDER",
    "WEBVIEW2_RELEASE_CHANNEL_PREFERENCE",
];

fn main() {
    // Started by an agent as its MCP server: no window, only the link to
    // the browser of the app it runs under.
    if std::env::args_os()
        .nth(1)
        .is_some_and(|arg| arg == term_browser::RELAY_ARG)
    {
        std::process::exit(relay::run());
    }
    // The same, for the other terminals.
    if std::env::args_os()
        .nth(1)
        .is_some_and(|arg| arg == term_team::RELAY_ARG)
    {
        std::process::exit(relay::run_team());
    }

    // Started by a link of DuckBord: the window that is open takes it, if
    // there is one. A link that is not right opens the app as always.
    if let Some(link) = std::env::args().nth(1).filter(|arg| duckbord::is_link(arg)) {
        if duckbord::delivered(&link) {
            return;
        }
    }

    // An installed build never takes them from its environment. This runs
    // before any other thread exists and before the web view is created.
    #[cfg(all(windows, not(debug_assertions)))]
    for name in WEB_VIEW_OVERRIDES {
        std::env::remove_var(name);
    }

    // The system's language until the configuration says which one.
    term_lang::set(lang::system());
    // First, so that what fails while the rest loads is written down.
    diagnostics::init();

    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder
        .register_asynchronous_uri_scheme_protocol(duckbord_page::LABEL, duckbord_page::answer);
    let app = builder
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(state::AppState::load())
        .manage(updates::Updates::default())
        .manage(browser::Browser::default())
        .manage(skynnet::Skynnet::default())
        .manage(skynnet_update::SkynnetUpdate::default())
        .manage(code::CodeWatch::default())
        .manage(duckbord::DuckBord::default())
        .manage(duckbord_page::Page::default())
        .manage(extensions::Extensions::default())
        .manage(team::Team::default())
        .manage(internet::Internet::default())
        .setup(|app| {
            use tauri::Manager;
            #[cfg(windows)]
            app.manage(bridge::Bridge::default());
            #[cfg(windows)]
            skynnet::start(app.handle());
            diagnostics::attach(app.handle(), &app.state::<state::AppState>().config());
            state::watch_config(app.handle());
            // Pictures pasted days ago are private data nobody needs any more.
            commands::sweep_pasted_pictures();
            updates::start(app.handle());
            duckbord::start(app.handle());
            internet::start(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_shells,
            commands::list_tools,
            commands::list_agents,
            commands::list_programs,
            commands::ssh_status,
            commands::get_config,
            commands::first_run,
            commands::set_language,
            commands::system_language,
            commands::open_config_file,
            commands::list_templates,
            commands::apply_template,
            commands::clipboard_paste,
            commands::read_background,
            commands::load_workspace,
            commands::save_workspace,
            commands::pick_folder,
            commands::history_list,
            commands::history_add,
            commands::pty_spawn,
            commands::pty_write,
            commands::pty_resize,
            commands::pty_kill,
            commands::session_place,
            commands::open_folder,
            session::load_session,
            session::save_session,
            session::set_agent,
            session::agent_conversation,
            commands::paths_exist,
            commands::reveal_path,
            commands::image_preview,
            commands::update_status,
            commands::update_look,
            commands::set_update_check,
            commands::update_install_now,
            skynnet_update::skynnet_update_status,
            skynnet_update::skynnet_update_install,
            commands::set_default_shell,
            commands::set_start_folder,
            commands::set_shortcut,
            commands::set_plan_suggestion,
            attention::set_attention,
            attention::notify_user,
            attention::window_in_use,
            internet::internet_online,
            autopilot::autopilot_rules,
            autopilot::autopilot_choose,
            autopilot::autopilot_create,
            autopilot::autopilot_open,
            autopilot::autopilot_add_rule,
            autopilot::autopilot_plan,
            browser::browser_tabs,
            browser::browser_new_tab,
            browser::browser_go,
            browser::browser_step,
            browser::browser_close_tab,
            browser::browser_view,
            browser::browser_place,
            browser::browser_stop_agent,
            skynnet::skynnet_tabs,
            skynnet::skynnet_watch,
            skynnet::skynnet_unwatch,
            skynnet::skynnet_stop_agent,
            skynnet::skynnet_close_tab,
            agent_setup::agent_browser_set,
            team::team_answer,
            code::code_watch,
            code::code_unwatch,
            code::code_read,
            duckbord::duckbord_view,
            duckbord::duckbord_show,
            duckbord::duckbord_folder_of,
            duckbord::duckbord_agents_set,
            duckbord::duckbord_web,
            duckbord::duckbord_web_set,
            duckbord::duckbord_card,
            duckbord_page::duckbord_page_show,
            duckbord_page::duckbord_page_hide,
            duckbord_page::duckbord_page_at,
            extensions::extensions_scan,
            extensions::extensions_probe,
            extensions::extensions_vulns,
            extensions::extensions_reveal,
            diagnostics::diag_record,
            diagnostics::diag_ready,
            diagnostics::diag_faults,
            diagnostics::diag_seen,
            diagnostics::diag_clear,
            diagnostics::diag_check,
            diagnostics::diag_report,
            diagnostics::diag_issue,
            diagnostics::diag_reveal,
        ])
        .build(tauri::generate_context!())
        .expect("the application failed to start");

    app.run(|handle, event| {
        // A new version the user did not install from its icon goes in as
        // the app closes: the next start is the new version.
        match event {
            RunEvent::ExitRequested { .. } => diagnostics::exiting(),
            RunEvent::Exit => {
                diagnostics::exiting();
                updates::install_on_exit(handle);
            }
            _ => {}
        }
    });
}
