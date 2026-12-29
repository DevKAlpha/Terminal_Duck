//! The language `duckbord` speaks to people in a terminal: Spanish or
//! English. Agents always get English, whatever this says.
//!
//! The program that runs `duckbord` may say which one (Terminal_Duck says
//! its own, see [`set_english`]). Otherwise `DUCKBORD_LANG` (`es` or `en`)
//! decides, and without it the language of the system: Spanish when it is
//! any kind of Spanish, English otherwise.

use std::sync::atomic::{AtomicU8, Ordering};

const UNKNOWN: u8 = 0;
const SPANISH: u8 = 1;
const ENGLISH: u8 = 2;

static LANG: AtomicU8 = AtomicU8::new(UNKNOWN);

/// Makes `duckbord` speak English (`true`) or Spanish (`false`).
pub fn set_english(on: bool) {
    LANG.store(if on { ENGLISH } else { SPANISH }, Ordering::Relaxed);
}

/// Whether `duckbord` speaks English: the language set, else the one of
/// `DUCKBORD_LANG`, else the system's.
pub fn english() -> bool {
    match LANG.load(Ordering::Relaxed) {
        SPANISH => false,
        ENGLISH => true,
        _ => {
            let on = from_env(std::env::var("DUCKBORD_LANG").ok().as_deref())
                .unwrap_or_else(system_english);
            set_english(on);
            on
        }
    }
}

/// The Spanish or the English of a text, by the language in use.
pub fn tr(es: &'static str, en: &'static str) -> &'static str {
    if english() {
        en
    } else {
        es
    }
}

/// `es` or `en` (also `es-MX`, `en_US.UTF-8`) says which; anything else, nothing.
fn from_env(value: Option<&str>) -> Option<bool> {
    let value = value?.trim().to_ascii_lowercase();
    if value.starts_with("es") {
        Some(false)
    } else if value.starts_with("en") {
        Some(true)
    } else {
        None
    }
}

/// Whether the system speaks anything but Spanish.
fn system_english() -> bool {
    #[cfg(windows)]
    {
        // SAFETY: takes nothing and only reads a setting of the user.
        let id = unsafe { windows_sys::Win32::Globalization::GetUserDefaultUILanguage() };
        // The primary language is in the low 10 bits; 0x0a is Spanish.
        id & 0x3ff != 0x0a
    }
    #[cfg(not(windows))]
    {
        ["LC_ALL", "LC_MESSAGES", "LANG"]
            .iter()
            .filter_map(|name| std::env::var(name).ok())
            .find(|value| !value.is_empty())
            .and_then(|value| from_env(Some(&value)))
            .unwrap_or(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_variable_says_spanish_or_english_and_nothing_else() {
        assert_eq!(from_env(Some("es")), Some(false));
        assert_eq!(from_env(Some(" es-MX ")), Some(false));
        assert_eq!(from_env(Some("EN")), Some(true));
        assert_eq!(from_env(Some("en_US.UTF-8")), Some(true));
        assert_eq!(from_env(Some("ko")), None);
        assert_eq!(from_env(Some("")), None);
        assert_eq!(from_env(None), None);
    }

    #[test]
    fn what_is_set_is_spoken() {
        set_english(true);
        assert_eq!(tr("Hola", "Hello"), "Hello");
        set_english(false);
        assert_eq!(tr("Hola", "Hello"), "Hola");
    }
}
