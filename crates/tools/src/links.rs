//! Which program opens the links of a scheme of its own (`terminal-duck:`).
//! It is written for this user only, so it needs no administrator.

use std::io;
use std::path::Path;

use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

/// Makes `program` open the links that start with `scheme` (`on`), or stops
/// it. Says whether something changed. Links that another program opens now
/// are left alone when it stops: they are not this program's any more.
pub fn set_link_program(scheme: &str, program: &Path, on: bool) -> io::Result<bool> {
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let key = format!(r"Software\Classes\{scheme}");
    let open = format!(r"{key}\shell\open\command");
    let program = program.to_str().ok_or(io::ErrorKind::InvalidInput)?;
    let command = format!("\"{program}\" \"%1\"");
    let ours = user
        .open_subkey(&open)
        .and_then(|key| key.get_value::<String, _>(""))
        .is_ok_and(|now| now.eq_ignore_ascii_case(&command));
    if ours == on {
        return Ok(false);
    }
    if on {
        let (root, _) = user.create_subkey(&key)?;
        root.set_value("", &format!("URL:{scheme}"))?;
        root.set_value("URL Protocol", &"")?;
        user.create_subkey(&open)?.0.set_value("", &command)?;
    } else {
        user.delete_subkey_all(&key)?;
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links_open_with_the_program_until_it_stops() {
        let scheme = format!("terminal-duck-test-{}", std::process::id());
        let (ours, other) = (Path::new(r"C:\a b\duck.exe"), Path::new(r"C:\other.exe"));
        let set = |program, on| set_link_program(&scheme, program, on).unwrap();
        let command = || {
            RegKey::predef(HKEY_CURRENT_USER)
                .open_subkey(format!(r"Software\Classes\{scheme}\shell\open\command"))
                .and_then(|key| key.get_value::<String, _>(""))
                .ok()
        };
        assert!(!set(ours, false));
        assert!(set(ours, true));
        assert!(!set(ours, true));
        assert_eq!(command().as_deref(), Some(r#""C:\a b\duck.exe" "%1""#));
        // Another copy of the program took them: they stay with it.
        assert!(set(other, true));
        assert!(!set(ours, false));
        assert!(command().is_some());
        assert!(set(other, false));
        assert!(command().is_none());
    }
}
