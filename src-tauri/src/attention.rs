//! Telling the user, outside the window, that AI agents wait for them.
//!
//! The window counts the terminals whose agent waits for permission and
//! sends the number here. It goes into the title of the window, onto the
//! taskbar (an overlay with the number on Windows, the badge elsewhere) and,
//! when it grows while the window is in the background, a request for
//! attention: the taskbar button flashes once. With none waiting, an agent
//! that finished its work shows a «:D» in the same places instead.
//!
//! When the user has to answer, the window also asks for a notification of
//! the system, with what the agent asks. It is shown from here, not from the
//! page, and only while the window is not the one in use.
//!
//! Whether the window is the one in use is asked of the system each time
//! (`in_use`). The web view's own idea (`document.hasFocus()`) and the
//! focus Tauri keeps both stay "focused" after the window is minimized from
//! the taskbar: the user was taken as looking, and nothing told them.

// The overlay picture is drawn only on Windows; other systems get a badge.
#![cfg_attr(not(windows), allow(dead_code))]

#[cfg(windows)]
use tauri::image::Image;
use tauri::{UserAttentionType, Window};

/// Whether `window` is the one in use: in front of the others and not
/// minimized. On Windows the system says which window is in front.
pub fn in_use<R: tauri::Runtime>(window: &Window<R>) -> bool {
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, IsIconic};
        let Ok(hwnd) = window.hwnd() else {
            return window.is_focused().unwrap_or(false);
        };
        // SAFETY: both only read the state of a window by its handle; a
        // handle that is gone gives "not in front" and "not minimized".
        unsafe { GetForegroundWindow() == hwnd && !IsIconic(hwnd).as_bool() }
    }
    #[cfg(not(windows))]
    {
        window.is_focused().unwrap_or(false) && !window.is_minimized().unwrap_or(false)
    }
}

/// Whether the window is the one in use, for the page: a request the user
/// is looking at does not squeak (see `in_use`).
#[tauri::command]
pub fn window_in_use(window: Window) -> bool {
    in_use(&window)
}

/// Side of the overlay picture, in pixels.
const SIZE: usize = 32;

/// The overlay pictures, 1 to 9 and "9+": a glossy ball in the colours of
/// the duck with the number, drawn from `icons/badge.svg` (straight RGBA).
const BADGES: [&[u8; SIZE * SIZE * 4]; 10] = [
    include_bytes!("../icons/badges/1.rgba"),
    include_bytes!("../icons/badges/2.rgba"),
    include_bytes!("../icons/badges/3.rgba"),
    include_bytes!("../icons/badges/4.rgba"),
    include_bytes!("../icons/badges/5.rgba"),
    include_bytes!("../icons/badges/6.rgba"),
    include_bytes!("../icons/badges/7.rgba"),
    include_bytes!("../icons/badges/8.rgba"),
    include_bytes!("../icons/badges/9.rgba"),
    include_bytes!("../icons/badges/9plus.rgba"),
];

/// The overlay picture for `count` waiting agents (at least one). More
/// than nine shows "9+".
pub fn badge_pixels(count: u32) -> Vec<u8> {
    let index = count.clamp(1, 10) as usize - 1;
    BADGES[index].to_vec()
}

/// The overlay picture of an agent that finished: the same ball with a
/// «:D», drawn from `icons/badge.svg` like the numbers.
const DONE: &[u8; SIZE * SIZE * 4] = include_bytes!("../icons/badges/done.rgba");

/// What the window and the taskbar show: `count` waiting agents, or a
/// «:D» when none waits and an agent finished (`done`), or nothing.
fn mark(count: u32, done: bool) -> Option<(String, Vec<u8>)> {
    if count > 0 {
        Some((count.to_string(), badge_pixels(count)))
    } else if done {
        Some((":D".to_string(), DONE.to_vec()))
    } else {
        None
    }
}

/// Shows `count` waiting agents on the window and the taskbar, or, with
/// none waiting, a «:D» when an agent finished (`done`). `ask` asks for
/// attention, which the system shows only when the window is in the
/// background. Every step is best effort: a desktop without badges still
/// gets the title.
#[tauri::command]
pub fn set_attention(window: Window, count: u32, done: bool, ask: bool) {
    let mark = mark(count, done);
    let title = match &mark {
        Some((text, _)) => format!("({text}) Terminal_Duck"),
        None => "Terminal_Duck".to_string(),
    };
    let _ = window.set_title(&title);
    #[cfg(windows)]
    {
        let pixels = mark.map(|(_, pixels)| pixels);
        let icon = pixels
            .as_deref()
            .map(|rgba| Image::new(rgba, SIZE as u32, SIZE as u32));
        let _ = window.set_overlay_icon(icon);
    }
    #[cfg(not(windows))]
    {
        // A badge of these systems holds a number only: the «:D» stays in the title.
        let _ = window.set_badge_count((count > 0).then_some(i64::from(count)));
    }
    if ask && !in_use(&window) {
        let _ = window.request_user_attention(Some(UserAttentionType::Informational));
    }
}

/// Longest title and body of a notification, in characters: what a toast shows.
const TITLE_MAX: usize = 80;
const BODY_MAX: usize = 240;

/// `text` cut to `max` characters, control characters out.
fn clean(text: &str, max: usize) -> String {
    let plain: String = text.chars().filter(|c| !c.is_control()).collect();
    if plain.chars().count() <= max {
        return plain;
    }
    let mut cut: String = plain.chars().take(max - 1).collect();
    cut.push('…');
    cut
}

/// A notification of the system: an agent waits for the user. Shown only
/// when the window is not the one in use; inside it, the squeak and the
/// numbers already tell.
#[tauri::command]
pub fn notify_user<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    window: tauri::Window<R>,
    title: String,
    body: String,
) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    if in_use(&window) {
        return Ok(());
    }
    app.notification()
        .builder()
        .title(clean(&title, TITLE_MAX))
        .body(clean(&body, BODY_MAX))
        .show()
        .map_err(|error| format!("could not show the notification: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pixel(rgba: &[u8], x: usize, y: usize) -> [u8; 4] {
        let at = (y * SIZE + x) * 4;
        rgba[at..at + 4].try_into().unwrap()
    }

    #[test]
    fn the_badge_is_a_round_mark_with_a_dark_number() {
        for count in 1..=10 {
            let rgba = badge_pixels(count);
            assert_eq!(rgba.len(), SIZE * SIZE * 4);
            assert_eq!(pixel(&rgba, 0, 0)[3], 0, "the corners are see-through");
            assert_eq!(pixel(&rgba, 31, 31)[3], 0);
            // The ball is opaque, and its left side is the duck's yellow.
            let side = pixel(&rgba, 4, 16);
            assert_eq!(side[3], 255);
            assert!(side[0] > 200 && side[1] > 150 && side[2] < 120, "{side:?}");
            // The number in the middle is dark.
            let darkest = (12..20)
                .flat_map(|y| (10..22).map(move |x| (x, y)))
                .map(|(x, y)| pixel(&rgba, x, y))
                .map(|[r, g, b, _]| u32::from(r) + u32::from(g) + u32::from(b))
                .min()
                .unwrap();
            assert!(darkest < 200, "count {count}: no dark number");
        }
    }

    #[test]
    fn notification_text_is_short_and_plain() {
        assert_eq!(clean("Claude Code\u{1b}[31m", 80), "Claude Code[31m");
        let long = "a".repeat(300);
        let cut = clean(&long, BODY_MAX);
        assert_eq!(cut.chars().count(), BODY_MAX);
        assert!(cut.ends_with('…'));
    }

    #[test]
    fn a_finished_agent_shows_the_same_ball_with_a_smile_while_none_waits() {
        let (text, rgba) = mark(0, true).unwrap();
        assert_eq!(text, ":D");
        assert_eq!(pixel(&rgba, 0, 0)[3], 0, "the corners are see-through");
        let side = pixel(&rgba, 4, 16);
        assert_eq!(side[3], 255);
        assert!(side[0] > 200 && side[1] > 150 && side[2] < 120, "{side:?}");
        assert!((0..10).all(|count| rgba != badge_pixels(count + 1)));
        // A request comes first.
        assert_eq!(mark(2, true).unwrap().0, "2");
        assert!(mark(0, false).is_none());
    }

    #[test]
    fn different_numbers_draw_differently_and_more_than_nine_fits() {
        assert_ne!(badge_pixels(1), badge_pixels(2));
        assert_eq!(badge_pixels(12), badge_pixels(40));
        assert_ne!(badge_pixels(9), badge_pixels(10));
    }
}
