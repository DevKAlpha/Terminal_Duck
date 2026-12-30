//! Whether the computer reaches the internet, as Windows knows it: its list
//! of networks says so, by the check the system runs anyway. With none, the
//! ducks of the terminals look for the connection. The app sends nothing of
//! its own to find out.

#![cfg_attr(not(windows), allow(dead_code))]

use std::sync::atomic::{AtomicU8, Ordering};

use tauri::{AppHandle, State};

/// The event the page hears when the internet comes (`true`) or goes.
pub const CHANGED: &str = "internet-changed";

/// What Windows said last; nothing yet is 0.
const ONLINE: u8 = 1;
const OFFLINE: u8 = 2;

/// Readings in a row with no internet before it counts as gone: while it
/// changes networks, Windows says "no internet" for a moment.
const GONE_AFTER: u32 = 2;

/// Whether there is internet, as Windows said last (see `ONLINE`).
#[derive(Default)]
pub struct Internet(AtomicU8);

impl Internet {
    /// `None` until Windows has said.
    pub fn online(&self) -> Option<bool> {
        match self.0.load(Ordering::Relaxed) {
            ONLINE => Some(true),
            OFFLINE => Some(false),
            _ => None,
        }
    }

    /// Keeps what Windows said; `true` when that changed.
    fn set(&self, online: bool) -> bool {
        let now = if online { ONLINE } else { OFFLINE };
        self.0.swap(now, Ordering::Relaxed) != now
    }
}

/// One more reading (`online`) after `gone` in a row with no internet: the
/// count to keep, and what to say now (`None`: not sure yet).
fn reading(gone: u32, online: bool) -> (u32, Option<bool>) {
    if online {
        return (0, Some(true));
    }
    let gone = gone.saturating_add(1);
    (gone, (gone >= GONE_AFTER).then_some(false))
}

/// Whether there is internet, for the page when it starts: `None` where
/// the system does not say (not yet, or not on Windows).
#[tauri::command]
pub fn internet_online(internet: State<'_, Internet>) -> Option<bool> {
    internet.online()
}

/// Asks Windows every few seconds, on a thread of its own, and tells the
/// page when the internet comes or goes. Nothing on other systems: the page
/// asks its web view.
pub fn start(app: &AppHandle) {
    #[cfg(windows)]
    {
        let app = app.clone();
        let _ = std::thread::Builder::new()
            .name("internet".into())
            .spawn(move || watch(&app));
    }
    #[cfg(not(windows))]
    let _ = app;
}

/// How often Windows is asked: a question to the system, not to the network.
#[cfg(windows)]
const EVERY: std::time::Duration = std::time::Duration::from_secs(3);

#[cfg(windows)]
fn watch(app: &AppHandle) {
    use tauri::{Emitter, Manager};
    use windows::Win32::Networking::NetworkListManager::{
        INetworkListManager, NetworkListManager, NLM_CONNECTIVITY_IPV4_INTERNET,
        NLM_CONNECTIVITY_IPV6_INTERNET,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    // SAFETY: this thread is the app's own, and joins the multithreaded
    // apartment once, for as long as the app runs.
    if unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_err() {
        return;
    }
    // SAFETY: the list of networks of the system, created on this thread.
    let list: INetworkListManager =
        match unsafe { CoCreateInstance(&NetworkListManager, None, CLSCTX_ALL) } {
            Ok(list) => list,
            Err(_) => return,
        };
    let internet = NLM_CONNECTIVITY_IPV4_INTERNET.0 | NLM_CONNECTIVITY_IPV6_INTERNET.0;
    let mut gone = 0;
    loop {
        // SAFETY: only reads what the system knows of its networks.
        if let Ok(connectivity) = unsafe { list.GetConnectivity() } {
            let said;
            (gone, said) = reading(gone, connectivity.0 & internet != 0);
            if let Some(online) = said {
                if app.state::<Internet>().set(online) {
                    let _ = app.emit_to("main", CHANGED, online);
                }
            }
        }
        std::thread::sleep(EVERY);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_nothing_until_windows_has_said() {
        let internet = Internet::default();
        assert_eq!(internet.online(), None);
        assert!(internet.set(false));
        assert_eq!(internet.online(), Some(false));
        assert!(!internet.set(false));
        assert!(internet.set(true));
        assert_eq!(internet.online(), Some(true));
    }

    #[test]
    fn the_internet_comes_at_once_and_goes_after_two_readings() {
        assert_eq!(reading(0, true), (0, Some(true)));
        assert_eq!(reading(5, true), (0, Some(true)));
        assert_eq!(reading(0, false), (1, None));
        assert_eq!(reading(1, false), (2, Some(false)));
        assert_eq!(reading(2, false), (3, Some(false)));
        assert_eq!(reading(u32::MAX, false), (u32::MAX, Some(false)));
    }
}
