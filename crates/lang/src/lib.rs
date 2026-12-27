//! The language the app speaks: Spanish or English.
//!
//! The user picks it the first time the app opens, and it is kept as
//! `language` in the configuration file. Until then the app speaks the
//! language of the system. Every message the native side writes for people
//! has its two versions side by side, and [`tr!`] picks the one of the
//! language in use:
//!
//! ```
//! use term_lang::{tr, Lang};
//! term_lang::with(Lang::En, || {
//!     assert_eq!(tr!("Lee la página", "Reads the page"), "Reads the page");
//! });
//! ```

use std::cell::Cell;
use std::sync::atomic::{AtomicU8, Ordering};

use serde::{Deserialize, Serialize};

/// A language of the app.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
    /// Spanish, the language the app was first written in.
    #[default]
    Es,
    En,
}

impl Lang {
    /// The code written in the configuration file: `es` or `en`.
    pub fn code(self) -> &'static str {
        match self {
            Self::Es => "es",
            Self::En => "en",
        }
    }

    /// `es` or `en`, in any case; anything else is not a language of the app.
    pub fn parse(code: &str) -> Option<Self> {
        match code.trim().to_ascii_lowercase().as_str() {
            "es" => Some(Self::Es),
            "en" => Some(Self::En),
            _ => None,
        }
    }

    /// The language of the app for a language of the system, given as a
    /// tag (`es-ES`, `es_CO.UTF-8`, `en-US`) or a Windows language id:
    /// Spanish for any kind of Spanish, English for everything else.
    pub fn from_tag(tag: &str) -> Self {
        let primary = tag
            .trim()
            .split(['-', '_', '.', '@'])
            .next()
            .unwrap_or_default();
        if primary.eq_ignore_ascii_case("es") {
            Self::Es
        } else {
            Self::En
        }
    }

    /// The language a Windows language id (`LANGID`) stands for: its low
    /// ten bits say the language, and `0x0A` is Spanish of any country.
    pub fn from_windows_id(id: u16) -> Self {
        if id & 0x3ff == 0x0a {
            Self::Es
        } else {
            Self::En
        }
    }
}

/// The language of the system from its usual variables (`LC_ALL`,
/// `LC_MESSAGES`, `LANG`, in that order), when one of them says one.
pub fn from_env() -> Option<Lang> {
    ["LC_ALL", "LC_MESSAGES", "LANG"]
        .iter()
        .filter_map(|name| std::env::var(name).ok())
        .find(|value| !value.is_empty() && value != "C" && value != "POSIX")
        .map(|value| Lang::from_tag(&value))
}

/// The language in use, for the whole app. Spanish until [`set`] says other.
static CURRENT: AtomicU8 = AtomicU8::new(0);

thread_local! {
    /// The language of one thread only, for [`with`]: tests run side by side
    /// and must not change each other's language.
    static OVERRIDE: Cell<Option<Lang>> = const { Cell::new(None) };
}

/// Makes `lang` the language of the app.
pub fn set(lang: Lang) {
    CURRENT.store(lang as u8, Ordering::Relaxed);
}

/// The language in use.
pub fn current() -> Lang {
    if let Some(lang) = OVERRIDE.with(Cell::get) {
        return lang;
    }
    match CURRENT.load(Ordering::Relaxed) {
        1 => Lang::En,
        _ => Lang::Es,
    }
}

/// Whether the app speaks English now.
pub fn is_en() -> bool {
    current() == Lang::En
}

/// Runs `work` with `lang` as the language of this thread only.
pub fn with<T>(lang: Lang, work: impl FnOnce() -> T) -> T {
    let before = OVERRIDE.with(|cell| cell.replace(Some(lang)));
    // Put back even if `work` panics: the next test on this thread must not
    // inherit the language.
    struct Restore(Option<Lang>);
    impl Drop for Restore {
        fn drop(&mut self) {
            OVERRIDE.with(|cell| cell.set(self.0));
        }
    }
    let _restore = Restore(before);
    work()
}

/// The Spanish or the English words of a message, by the language in use.
/// Only the chosen one is worked out, so each side may be a `format!`.
#[macro_export]
macro_rules! tr {
    ($es:expr, $en:expr $(,)?) => {
        if $crate::is_en() {
            $en
        } else {
            $es
        }
    };
}

/// [`format!`] with the Spanish or the English text, by the language in
/// use: `trf!("{n} pestañas", "{n} tabs")`, or with arguments after both.
#[macro_export]
macro_rules! trf {
    ($es:literal, $en:literal $(, $arg:expr)* $(,)?) => {
        if $crate::is_en() {
            format!($en $(, $arg)*)
        } else {
            format!($es $(, $arg)*)
        }
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_go_both_ways() {
        for lang in [Lang::Es, Lang::En] {
            assert_eq!(Lang::parse(lang.code()), Some(lang));
        }
        assert_eq!(Lang::parse(" EN "), Some(Lang::En));
        assert_eq!(Lang::parse("fr"), None);
        assert_eq!(serde_json::to_string(&Lang::En).unwrap(), "\"en\"");
        assert_eq!(serde_json::from_str::<Lang>("\"es\"").unwrap(), Lang::Es);
    }

    #[test]
    fn any_kind_of_spanish_is_spanish_and_the_rest_english() {
        for tag in ["es", "es-ES", "es-419", "es_CO.UTF-8", "ES-mx"] {
            assert_eq!(Lang::from_tag(tag), Lang::Es, "{tag}");
        }
        for tag in ["en-US", "pt-BR", "fr_FR.UTF-8", "", "est"] {
            assert_eq!(Lang::from_tag(tag), Lang::En, "{tag}");
        }
        // Spanish of Spain (0x0C0A) and of Mexico (0x080A); English (0x0409).
        assert_eq!(Lang::from_windows_id(0x0c0a), Lang::Es);
        assert_eq!(Lang::from_windows_id(0x080a), Lang::Es);
        assert_eq!(Lang::from_windows_id(0x0409), Lang::En);
    }

    #[test]
    fn tr_picks_the_words_of_the_language_and_works_out_only_those() {
        let worked = Cell::new(0);
        let count = |text: &str| {
            worked.set(worked.get() + 1);
            text.to_owned()
        };
        with(Lang::En, || {
            assert_eq!(tr!(count("hola"), count("hello")), "hello");
        });
        with(Lang::Es, || {
            assert_eq!(tr!("hola", "hello"), "hola");
        });
        assert_eq!(worked.get(), 1);
    }

    #[test]
    fn trf_formats_the_text_of_the_language() {
        let n = 3;
        with(Lang::En, || {
            assert_eq!(trf!("{n} pestañas", "{n} tabs"), "3 tabs");
            assert_eq!(trf!("{} de {}", "{} of {}", 1, 2), "1 of 2");
        });
        with(Lang::Es, || {
            assert_eq!(trf!("{n} pestañas", "{n} tabs"), "3 pestañas")
        });
    }

    #[test]
    fn with_changes_this_thread_only_and_puts_the_language_back() {
        let outside = current();
        with(Lang::En, || {
            assert!(is_en());
            let other = std::thread::spawn(current).join().unwrap();
            assert_eq!(other, outside);
        });
        assert_eq!(current(), outside);
    }
}
