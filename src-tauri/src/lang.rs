//! The language the native side speaks: the one of the configuration, or
//! the system's while the user has not picked one.

use term_config::{Config, Lang};

/// The language of the system: Spanish when Windows or Linux speaks any
/// kind of Spanish, English otherwise.
pub fn system() -> Lang {
    #[cfg(windows)]
    {
        // SAFETY: takes nothing and only reads a setting of the user.
        let id = unsafe { windows::Win32::Globalization::GetUserDefaultUILanguage() };
        Lang::from_windows_id(id)
    }
    #[cfg(not(windows))]
    {
        term_lang::from_env().unwrap_or(Lang::En)
    }
}

/// The language of `config`, or the system's.
pub fn of(config: &Config) -> Lang {
    config.language.unwrap_or_else(system)
}

/// Makes the language of `config` the one the native side speaks.
pub fn follow(config: &Config) {
    term_lang::set(of(config));
}
