//! What the user may share: a report in Markdown, and the address of a new
//! issue on GitHub with a summary filled in. Nothing is sent from here: the
//! user reads the report, copies it and sends the issue themselves.

use crate::checks::{Check, Verdict};
use crate::faults::Fault;
use crate::redact::{clip, Redactor};
use crate::time::rfc3339;
use term_lang::{tr, trf};

/// Where issues of Terminal_Duck are opened. Fixed here, never taken from
/// the window.
pub const NEW_ISSUE: &str = "https://github.com/DevKAlpha/Terminal_Duck/issues/new";
/// Longest address of a new issue: browsers and GitHub refuse longer ones.
pub const MAX_URL: usize = 7000;
/// Faults and log lines the report carries.
pub const REPORT_FAULTS: usize = 20;
pub const REPORT_LINES: usize = 200;

/// The app and the machine it runs on.
#[derive(Debug, Clone, Default)]
pub struct About {
    pub version: String,
    /// The system and its version: «Windows 11 (25H2, build 26200.7462)».
    pub os: String,
    pub arch: String,
    pub webview: Option<String>,
    pub shells: Vec<String>,
    pub startup_ms: Option<u64>,
}

/// The report, in Markdown, clean of keys and of the name of the user.
pub fn report(
    about: &About,
    checks: &[Check],
    faults: &[Fault],
    log_tail: &[String],
    redactor: &Redactor,
    now_ms: u64,
) -> String {
    let clean = |text: &str| redactor.clean(text);
    let mut out = String::new();
    out.push_str(tr!(
        "## Informe de Terminal_Duck\n\n",
        "## Terminal_Duck report\n\n"
    ));
    out.push_str(&trf!(
        "- Versión: {}\n",
        "- Version: {}\n",
        clean(&about.version)
    ));
    out.push_str(&trf!(
        "- Sistema: {} · {}\n",
        "- System: {} · {}\n",
        clean(&about.os),
        clean(&about.arch)
    ));
    if let Some(webview) = &about.webview {
        out.push_str(&format!("- WebView2: {}\n", clean(webview)));
    }
    if !about.shells.is_empty() {
        out.push_str(&format!("- Shells: {}\n", clean(&about.shells.join(", "))));
    }
    if let Some(ms) = about.startup_ms {
        out.push_str(&trf!("- Arranque: {ms} ms\n", "- Start-up: {ms} ms\n"));
    }
    out.push_str(&trf!(
        "- Fecha del informe: {}\n",
        "- Date of the report: {}\n",
        rfc3339(now_ms)
    ));

    if !checks.is_empty() {
        out.push_str(tr!("\n### Comprobación\n\n", "\n### Check\n\n"));
        for check in checks {
            let mark = match check.verdict {
                Verdict::Ok => "✓",
                Verdict::Warn => "▲",
                Verdict::Error => "✗",
            };
            out.push_str(&format!(
                "- {mark} {}: {}\n",
                check.label,
                clean(&check.detail)
            ));
        }
    }

    out.push_str(&trf!(
        "\n### Fallos ({})\n\n",
        "\n### Faults ({})\n\n",
        faults.len()
    ));
    if faults.is_empty() {
        out.push_str(tr!("Ninguno registrado.\n", "None recorded.\n"));
    }
    for fault in faults.iter().take(REPORT_FAULTS) {
        out.push_str(&trf!(
            "- `{}/{}` · {} · desde {} · última vez {} ({})\n  {}\n",
            "- `{}/{}` · {} · since {} · last time {} ({})\n  {}\n",
            clean(&fault.area),
            clean(&fault.code),
            times(fault.count),
            clean(&fault.since),
            rfc3339(fault.last_seen),
            clean(&fault.version),
            clean(&fault.message),
        ));
    }
    if faults.len() > REPORT_FAULTS {
        out.push_str(&trf!(
            "- … y {} más.\n",
            "- … and {} more.\n",
            faults.len() - REPORT_FAULTS
        ));
    }

    let start = log_tail.len().saturating_sub(REPORT_LINES);
    out.push_str(&trf!(
        "\n### Registro (últimas {} líneas)\n\n````text\n",
        "\n### Log (last {} lines)\n\n````text\n",
        log_tail.len() - start
    ));
    for line in &log_tail[start..] {
        out.push_str(&clean(line).replace("````", "'''"));
        out.push('\n');
    }
    out.push_str("````\n");
    out
}

/// The address of a new issue about `fault` (or about the app, without
/// one), with a title and a summary filled in. The full report does not
/// fit in an address: the body asks the user to paste it.
pub fn issue_url(about: &About, fault: Option<&Fault>, redactor: &Redactor) -> String {
    let clean = |text: &str| redactor.clean(text);
    let title = match fault {
        Some(fault) => trf!(
            "Fallo: {}/{} — {}",
            "Fault: {}/{} — {}",
            clean(&fault.area),
            clean(&fault.code),
            clip(&clean(&fault.message), 60)
        ),
        None => trf!(
            "Informe de Terminal_Duck {}",
            "Terminal_Duck report {}",
            clean(&about.version)
        ),
    };
    // Shorter and shorter messages until the address fits.
    for room in [400, 150, 0] {
        let mut body = String::new();
        body.push_str(
            tr!("### Qué pasó\n\n<!-- Cuéntalo con tus palabras: qué hacías y qué esperabas. -->\n\n", "### What happened\n\n<!-- Tell it in your words: what you were doing and what you expected. -->\n\n"),
        );
        body.push_str(tr!("### Datos\n\n", "### Data\n\n"));
        body.push_str(&trf!(
            "- Versión: {}\n",
            "- Version: {}\n",
            clean(&about.version)
        ));
        body.push_str(&trf!(
            "- Sistema: {} · {}\n",
            "- System: {} · {}\n",
            clean(&about.os),
            clean(&about.arch)
        ));
        if let Some(fault) = fault {
            body.push_str(&trf!(
                "- Fallo: `{}/{}` · {} · desde {}\n",
                "- Fault: `{}/{}` · {} · since {}\n",
                clean(&fault.area),
                clean(&fault.code),
                times(fault.count),
                clean(&fault.since)
            ));
            if room > 0 {
                body.push_str(&trf!(
                    "- Mensaje: {}\n",
                    "- Message: {}\n",
                    clip(&clean(&fault.message), room)
                ));
            }
        }
        body.push_str(
            tr!("\n### Informe completo\n\nLa app copió el informe en tu portapapeles. Pégalo aquí debajo y revísalo antes de enviar.\n", "\n### Full report\n\nThe app copied the report to your clipboard. Paste it below and check it before sending.\n"),
        );
        let url = format!(
            "{NEW_ISSUE}?title={}&body={}",
            encode(&title),
            encode(&body)
        );
        if url.len() <= MAX_URL || room == 0 {
            return url;
        }
    }
    unreachable!("the last try always returns")
}

fn times(count: u32) -> String {
    if count == 1 {
        tr!("1 vez", "once").to_owned()
    } else {
        trf!("{count} veces", "{count} times")
    }
}

/// `text` as it can go in a query string: every byte but letters, digits
/// and `-_.~` as `%XX`.
fn encode(text: &str) -> String {
    let mut out = String::with_capacity(text.len() * 3);
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::Level;

    fn about() -> About {
        About {
            version: "0.3.0".into(),
            os: "Windows 11 (25H2, build 26200)".into(),
            arch: "x86_64".into(),
            webview: Some("131.0".into()),
            shells: vec!["PowerShell".into()],
            startup_ms: Some(900),
        }
    }

    fn fault(message: &str) -> Fault {
        Fault {
            area: "pty".into(),
            code: "exited_early".into(),
            message: message.into(),
            level: Level::Error,
            since: "0.3.0".into(),
            version: "0.3.0".into(),
            first_seen: 0,
            last_seen: 1_798_155_637_123,
            count: 3,
            seen: false,
        }
    }

    #[test]
    fn the_report_carries_no_keys_and_no_name_of_the_user() {
        let redactor = Redactor::new(Some(Path::new(r"C:\Users\Ana")));
        let text = report(
            &about(),
            &[],
            &[fault(r"no abre C:\Users\Ana\x con GITHUB_TOKEN=abc")],
            &[r"2026 ERROR a b C:\Users\Ana\y ghp_abcdefghijklmnopqrstuvwxyz0123".into()],
            &redactor,
            0,
        );
        assert!(!text.contains("Ana"), "{text}");
        assert!(!text.contains("abc"), "{text}");
        assert!(!text.contains("ghp_"), "{text}");
        assert!(text.contains(r"~\x"));
        assert!(text.contains("`pty/exited_early` · 3 veces · desde 0.3.0"));
        assert!(text.contains("- Arranque: 900 ms"));
        assert!(text.contains("### Registro (últimas 1 líneas)"));
    }

    #[test]
    fn the_report_says_when_there_are_no_faults() {
        let text = report(&about(), &[], &[], &[], &Redactor::default(), 0);
        assert!(text.contains("### Fallos (0)\n\nNinguno registrado."));
    }

    #[test]
    fn the_issue_goes_to_the_repository_with_its_text_encoded() {
        let url = issue_url(
            &about(),
            Some(&fault("falló & salió #1")),
            &Redactor::default(),
        );
        assert!(url.starts_with(&format!("{NEW_ISSUE}?title=Fallo%3A%20pty%2Fexited_early")));
        assert!(url.contains("%26%20sali%C3%B3%20%231"));
        assert!(!url.contains(' '));
        assert!(!url[NEW_ISSUE.len() + 1..].contains('#'));
        assert!(url.contains("&body="));
    }

    #[test]
    fn a_long_message_is_cut_until_the_issue_fits() {
        let url = issue_url(
            &about(),
            Some(&fault(&"ñ".repeat(5000))),
            &Redactor::default(),
        );
        assert!(url.len() <= MAX_URL, "{}", url.len());
        let general = issue_url(&about(), None, &Redactor::default());
        assert!(general.contains("Informe%20de%20Terminal_Duck%200.3.0"));
    }
}
