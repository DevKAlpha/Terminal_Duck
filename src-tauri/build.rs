/// Every command the UI can call. Each one needs its permission in a
/// capability, and only the main web view holds one: the pages shown in the
/// tabs of the side panel's browser can call none of them, whatever address
/// they come from.
const COMMANDS: &[&str] = &[
    "list_shells",
    "list_tools",
    "list_agents",
    "list_programs",
    "ssh_status",
    "get_config",
    "open_config_file",
    "list_templates",
    "apply_template",
    "clipboard_paste",
    "read_background",
    "load_workspace",
    "save_workspace",
    "pick_folder",
    "history_list",
    "history_add",
    "pty_spawn",
    "pty_write",
    "pty_resize",
    "pty_kill",
    "session_place",
    "open_folder",
    "paths_exist",
    "reveal_path",
    "image_preview",
    "update_status",
    "update_install_now",
    "set_default_shell",
    "set_start_folder",
    "set_shortcut",
    "set_plan_suggestion",
    "set_attention",
    "notify_user",
    "window_in_use",
    "autopilot_rules",
    "autopilot_choose",
    "autopilot_create",
    "autopilot_open",
    "autopilot_add_rule",
    "autopilot_plan",
    "browser_tabs",
    "browser_new_tab",
    "browser_go",
    "browser_step",
    "browser_close_tab",
    "browser_view",
    "browser_place",
    "browser_stop_agent",
    "agent_browser_set",
    "code_watch",
    "code_unwatch",
    "code_read",
];

fn main() {
    let attributes = tauri_build::Attributes::new()
        .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS));
    tauri_build::try_build(attributes).expect("the Tauri build step failed");
}
