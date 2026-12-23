//! What this program remembers about DuckBord on the web: whether the person
//! lets agents use it, and the keys. One file in the person's data folder.

use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::handshake::{hex, random, unhex, Key};
use crate::paths;

/// How long a pairing link works.
pub const PAIRING_SECONDS: u64 = 5 * 60;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Web {
    /// The person lets agents use DuckBord in the browser.
    pub enabled: bool,
    /// Between the agents' programs and the hub.
    hub_key: Option<String>,
    /// Between the hub and the browser.
    page_key: Option<String>,
    pairing: Option<Pairing>,
}

/// The key of a pairing link: it works once, and not for long.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Pairing {
    key: String,
    /// Seconds since 1970.
    until: u64,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_secs())
}

fn key(text: &Option<String>) -> Option<Key> {
    unhex(text.as_deref()?)
}

fn file() -> io::Result<PathBuf> {
    let data = paths::duckbord().ok_or(io::ErrorKind::NotFound)?;
    Ok(data.join("agents").join("web.json"))
}

impl Web {
    /// Without the file, or with one that is damaged, nothing is allowed.
    pub fn load() -> Self {
        file()
            .and_then(fs::read_to_string)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    }

    /// Replaces the file in one step.
    pub fn save(&self) -> io::Result<()> {
        let path = file()?;
        let folder = path.parent().ok_or(io::ErrorKind::NotFound)?;
        fs::create_dir_all(folder)?;
        let draft = path.with_extension(format!("{}.tmp", &hex(&random())[..8]));
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        options
            .open(&draft)?
            .write_all(serde_json::to_string(self)?.as_bytes())?;
        fs::rename(&draft, &path).inspect_err(|_| {
            let _ = fs::remove_file(&draft);
        })
    }

    pub fn hub_key(&self) -> Option<Key> {
        key(&self.hub_key).filter(|_| self.enabled)
    }

    pub fn page_key(&self) -> Option<Key> {
        key(&self.page_key).filter(|_| self.enabled)
    }

    pub fn is_paired(&self) -> bool {
        self.page_key().is_some()
    }

    /// Lets agents use the web, with a new pairing link. The browser that was
    /// paired goes on until the new one takes its place.
    pub fn start_pairing(&mut self) -> String {
        self.enabled = true;
        if self.hub_key.is_none() {
            self.hub_key = Some(hex(&random()));
        }
        let key = hex(&random());
        self.pairing = Some(Pairing {
            key: key.clone(),
            until: now() + PAIRING_SECONDS,
        });
        key
    }

    pub fn pairing_key(&self) -> Option<Key> {
        let pairing = self.pairing.as_ref().filter(|p| p.until > now())?;
        unhex(&pairing.key).filter(|_| self.enabled)
    }

    /// The browser took the link: from now on it uses `key`.
    pub fn finish_pairing(&mut self, key: &Key) {
        self.page_key = Some(hex(key));
        self.pairing = None;
    }

    /// Forgets every key.
    pub fn turn_off(&mut self) {
        *self = Self::default();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pairing_link_works_once_and_not_for_long() {
        let mut web = Web::default();
        assert!(web.pairing_key().is_none());
        let link = web.start_pairing();
        assert_eq!(web.pairing_key(), unhex(&link));
        web.finish_pairing(&[1; 32]);
        assert!(web.pairing_key().is_none());
        assert_eq!(web.page_key(), Some([1; 32]));

        web.start_pairing();
        web.pairing.as_mut().unwrap().until = now();
        assert!(web.pairing_key().is_none());
    }

    #[test]
    fn off_means_no_keys() {
        let mut web = Web::default();
        web.start_pairing();
        web.finish_pairing(&[1; 32]);
        web.enabled = false;
        assert!(web.hub_key().is_none() && web.page_key().is_none());
        web.turn_off();
        assert_eq!(web, Web::default());
    }
}
