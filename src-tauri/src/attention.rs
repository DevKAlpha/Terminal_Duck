//! Telling the user, outside the window, that AI agents wait for them.
//!
//! The window counts the terminals whose agent waits for permission and
//! sends the number here. It goes into the title of the window, onto the
//! taskbar (an overlay with the number on Windows, the badge elsewhere) and,
//! when it grows while the window is in the background, a request for
//! attention: the taskbar button flashes once.

// The overlay picture is drawn only on Windows; other systems get a badge.
#![cfg_attr(not(windows), allow(dead_code))]

#[cfg(windows)]
use tauri::image::Image;
use tauri::{UserAttentionType, Window};

/// Side of the overlay picture, in pixels.
const SIZE: usize = 32;

/// Digits of 3 by 5 dots, and a plus for more than nine.
const GLYPHS: [[u8; 5]; 11] = [
    [0b111, 0b101, 0b101, 0b101, 0b111],
    [0b010, 0b110, 0b010, 0b010, 0b111],
    [0b111, 0b001, 0b111, 0b100, 0b111],
    [0b111, 0b001, 0b111, 0b001, 0b111],
    [0b101, 0b101, 0b111, 0b001, 0b001],
    [0b111, 0b100, 0b111, 0b001, 0b111],
    [0b111, 0b100, 0b111, 0b101, 0b111],
    [0b111, 0b001, 0b001, 0b001, 0b001],
    [0b111, 0b101, 0b111, 0b101, 0b111],
    [0b111, 0b101, 0b111, 0b001, 0b111],
    [0b000, 0b010, 0b111, 0b010, 0b000],
];

const YELLOW: [u8; 4] = [250, 204, 21, 255];
const INK: [u8; 4] = [31, 28, 27, 255];

/// The overlay picture for `count` waiting agents: a yellow disc, like the
/// duck, with the number in dark dots. More than nine shows "9+".
pub fn badge_pixels(count: u32) -> Vec<u8> {
    let mut rgba = vec![0u8; SIZE * SIZE * 4];
    let mut put = |x: usize, y: usize, colour: [u8; 4]| {
        if x < SIZE && y < SIZE {
            let at = (y * SIZE + x) * 4;
            rgba[at..at + 4].copy_from_slice(&colour);
        }
    };
    let centre = (SIZE as f32 - 1.0) / 2.0;
    for y in 0..SIZE {
        for x in 0..SIZE {
            let distance = ((x as f32 - centre).powi(2) + (y as f32 - centre).powi(2)).sqrt();
            if distance <= 15.5 {
                put(x, y, if distance > 14.0 { INK } else { YELLOW });
            }
        }
    }
    let glyphs: Vec<usize> = if count > 9 {
        vec![9, 10]
    } else {
        vec![count as usize]
    };
    // One digit is drawn bigger than two.
    let scale = if glyphs.len() == 1 { 4 } else { 3 };
    let width = glyphs.len() * 3 * scale + (glyphs.len() - 1) * scale;
    let left = (SIZE - width) / 2;
    let top = (SIZE - 5 * scale) / 2;
    for (index, glyph) in glyphs.iter().enumerate() {
        let origin = left + index * 4 * scale;
        for (row, bits) in GLYPHS[*glyph].iter().enumerate() {
            for column in 0..3 {
                if bits & (0b100 >> column) == 0 {
                    continue;
                }
                for dy in 0..scale {
                    for dx in 0..scale {
                        put(origin + column * scale + dx, top + row * scale + dy, INK);
                    }
                }
            }
        }
    }
    rgba
}

/// Shows `count` waiting agents on the window and the taskbar. `ask` asks
/// for attention, which the system shows only when the window is in the
/// background. Every step is best effort: a desktop without badges still
/// gets the title.
#[tauri::command]
pub fn set_attention(window: Window, count: u32, ask: bool) {
    let title = if count > 0 {
        format!("({count}) Terminal_Duck")
    } else {
        "Terminal_Duck".to_string()
    };
    let _ = window.set_title(&title);
    #[cfg(windows)]
    {
        let pixels = (count > 0).then(|| badge_pixels(count));
        let icon = pixels
            .as_deref()
            .map(|rgba| Image::new(rgba, SIZE as u32, SIZE as u32));
        let _ = window.set_overlay_icon(icon);
    }
    #[cfg(not(windows))]
    {
        let _ = window.set_badge_count((count > 0).then_some(i64::from(count)));
    }
    if ask && !window.is_focused().unwrap_or(true) {
        let _ = window.request_user_attention(Some(UserAttentionType::Informational));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pixel(rgba: &[u8], x: usize, y: usize) -> [u8; 4] {
        let at = (y * SIZE + x) * 4;
        rgba[at..at + 4].try_into().unwrap()
    }

    #[test]
    fn the_badge_is_a_yellow_disc_with_dark_dots() {
        let rgba = badge_pixels(1);

        assert_eq!(rgba.len(), SIZE * SIZE * 4);
        assert_eq!(pixel(&rgba, 0, 0)[3], 0, "the corners are see-through");
        assert_eq!(pixel(&rgba, 4, 16), YELLOW);
        // The middle column of a "1" is drawn.
        assert_eq!(pixel(&rgba, 16, 16), INK);
    }

    #[test]
    fn different_numbers_draw_differently_and_more_than_nine_fits() {
        assert_ne!(badge_pixels(1), badge_pixels(2));
        assert_eq!(badge_pixels(12), badge_pixels(40));
        assert_ne!(badge_pixels(9), badge_pixels(10));
    }
}
