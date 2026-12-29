//! How this program and DuckBord prove to each other that they share a key,
//! without sending it: each side signs both random numbers (HMAC-SHA-256)
//! under its own label, so nobody can send one side's proof back as the
//! other's, nor use it again in another conversation.
//!
//! DuckBord has the same words in `apps/desktop/src/agentDoor.ts` and
//! `apps/web/src/controllers/agents/handshake.ts`.

use hmac::{Hmac, KeyInit, Mac};
use sha2::{Digest, Sha256};

pub type Key = [u8; 32];

/// 32 random bytes from the system. Without them nothing here is safe, so a
/// system that cannot give them ends the program.
pub fn random() -> Key {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes).expect("the system gives random numbers");
    bytes
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// A key or a random number as it travels: 64 hexadecimal digits.
pub fn unhex(text: &str) -> Option<Key> {
    let digits = text.as_bytes();
    if digits.len() != 64 {
        return None;
    }
    let digit = |d: u8| match d {
        b'0'..=b'9' => Some(d - b'0'),
        b'a'..=b'f' => Some(d - b'a' + 10),
        _ => None,
    };
    let mut key = [0; 32];
    for (byte, pair) in key.iter_mut().zip(digits.as_chunks::<2>().0) {
        *byte = digit(pair[0])? << 4 | digit(pair[1])?;
    }
    Some(key)
}

pub fn sha256(bytes: &[u8]) -> String {
    hex(&Sha256::digest(bytes))
}

/// The side that signs.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Side {
    /// Whoever connects.
    Client,
    /// Whoever was waiting for the connection.
    Server,
    /// Not a side: the lasting key made from the one of a pairing link.
    Key,
}

fn mac(key: &Key, side: Side, server_nonce: &str, client_nonce: &str) -> Hmac<Sha256> {
    let side = match side {
        Side::Client => "client",
        Side::Server => "server",
        Side::Key => "key",
    };
    let mut mac = Hmac::<Sha256>::new_from_slice(key).expect("HMAC takes keys of any length");
    mac.update(format!("duckbord-{side}|{server_nonce}|{client_nonce}").as_bytes());
    mac
}

pub fn sign(key: &Key, side: Side, server_nonce: &str, client_nonce: &str) -> Key {
    mac(key, side, server_nonce, client_nonce)
        .finalize()
        .into_bytes()
        .into()
}

/// Whether `proof` is the signature of `side`. Takes the same time whatever
/// the proof is, so the time says nothing about the right one.
pub fn proves(key: &Key, side: Side, server_nonce: &str, client_nonce: &str, proof: &str) -> bool {
    unhex(proof).is_some_and(|proof| {
        mac(key, side, server_nonce, client_nonce)
            .verify_slice(&proof)
            .is_ok()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hexadecimal_goes_and_comes_back() {
        let key = random();
        assert_eq!(unhex(&hex(&key)), Some(key));
        for bad in ["", "00", &"g".repeat(64), &"A".repeat(64), &"0".repeat(65)] {
            assert_eq!(unhex(bad), None, "{bad}");
        }
    }

    /// The same numbers as in DuckBord's tests: the three programs agree.
    #[test]
    fn signs_like_duckbord() {
        let proof = sign(&[7; 32], Side::Client, "aa", "bb");
        assert_eq!(hex(&proof), include_str!("../tests/proof.txt").trim());
    }

    #[test]
    fn a_proof_works_for_one_side_and_one_conversation() {
        let key = random();
        let proof = hex(&sign(&key, Side::Client, "a", "b"));
        assert!(proves(&key, Side::Client, "a", "b", &proof));
        assert!(!proves(&key, Side::Server, "a", "b", &proof));
        assert!(!proves(&key, Side::Client, "c", "b", &proof));
        assert!(!proves(&random(), Side::Client, "a", "b", &proof));
        assert!(!proves(&key, Side::Client, "a", "b", ""));
    }
}
