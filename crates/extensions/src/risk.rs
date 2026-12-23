//! What deserves a look in what an agent runs or reaches: keys written in
//! files, scripts downloaded and run, programs in temporary folders,
//! packages that change under the user's feet, addresses without
//! encryption. Text only: nothing is run and nothing is fetched.

use std::path::Path;

use crate::{Ecosystem, Level, Package, Warning};

/// What a secret is shown as.
pub const MASK: &str = "•••";

/// Whether `name` (of an environment variable, a header or a flag) names a
/// key, a token or a password.
pub fn is_secret_name(name: &str) -> bool {
    let upper = name.trim_start_matches('-').to_ascii_uppercase();
    let upper = upper.replace('-', "_");
    [
        "TOKEN",
        "SECRET",
        "PASSWORD",
        "PASSWD",
        "CREDENTIAL",
        "BEARER",
        "COOKIE",
        "AUTHORIZATION",
        "API_KEY",
        "APIKEY",
        "ACCESS_KEY",
        "PRIVATE_KEY",
    ]
    .iter()
    .any(|word| upper.contains(word))
        || upper == "KEY"
        || upper.ends_with("_KEY")
        || upper == "PAT"
        || upper.ends_with("_PAT")
        || upper == "AUTH"
        || upper.ends_with("_AUTH")
        || upper.starts_with("X_API_KEY")
}

/// Whether `value` is not a secret itself but points to one (`${TOKEN}`,
/// `{env:TOKEN}`, `%TOKEN%`), is empty, or is an example to fill in
/// (`<your-key>`).
pub fn is_reference(value: &str) -> bool {
    let value = value.trim();
    let value = value
        .strip_prefix("Bearer ")
        .or_else(|| value.strip_prefix("bearer "))
        .unwrap_or(value)
        .trim();
    let upper = value.to_ascii_uppercase();
    value.is_empty()
        || value.contains("${")
        || value.starts_with('$')
        || value.contains("{env:")
        || (value.len() > 2 && value.starts_with('%') && value.ends_with('%'))
        || (value.contains('<') && value.contains('>'))
        || upper.contains("YOUR")
        || upper.contains("CHANGEME")
        || upper.contains("REPLACE")
        || value
            .chars()
            .all(|c| c == 'x' || c == 'X' || c == '*' || c == '.')
}

/// Known shapes of keys and tokens: OpenAI, Anthropic and Stripe (`sk-`),
/// GitHub, GitLab, Slack, AWS, Google, Hugging Face, npm, PyPI, and JWTs.
pub fn looks_like_key(value: &str) -> bool {
    const PREFIXES: [&str; 20] = [
        "sk-",
        "sk_live_",
        "sk_test_",
        "rk_live_",
        "ghp_",
        "gho_",
        "ghu_",
        "ghs_",
        "ghr_",
        "github_pat_",
        "glpat-",
        "xoxb-",
        "xoxp-",
        "xoxa-",
        "AKIA",
        "AIza",
        "ya29.",
        "hf_",
        "npm_",
        "pypi-",
    ];
    let value = value.trim();
    let tokenish = |rest: &str| {
        rest.len() >= 16
            && rest
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
    };
    PREFIXES
        .iter()
        .any(|prefix| value.strip_prefix(prefix).is_some_and(tokenish))
        || (value.starts_with("eyJ") && value.matches('.').count() == 2 && tokenish(value))
}

/// `arg` as it can be shown: a key in it is masked (`--api-key=•••`, a
/// token, the password of an address).
pub fn masked(arg: &str) -> String {
    if let Some((flag, value)) = arg.split_once('=') {
        if flag.starts_with('-') && (is_secret_name(flag) || looks_like_key(value)) {
            return format!("{flag}={MASK}");
        }
    }
    if looks_like_key(arg) {
        return MASK.to_owned();
    }
    if arg.contains("://") {
        return masked_url(arg);
    }
    arg.to_owned()
}

/// `url` with the password of its user and the values of key-like query
/// parameters masked.
pub fn masked_url(url: &str) -> String {
    let Some((scheme, rest)) = url.split_once("://") else {
        return url.to_owned();
    };
    let (authority, path) = match rest.find(['/', '?', '#']) {
        Some(at) => rest.split_at(at),
        None => (rest, ""),
    };
    let authority = match authority.rsplit_once('@') {
        Some((user, host)) if user.contains(':') => {
            let name = user.split(':').next().unwrap_or("");
            format!("{name}:{MASK}@{host}")
        }
        Some((user, host)) if looks_like_key(user) => format!("{MASK}@{host}"),
        _ => authority.to_owned(),
    };
    let path = match path.split_once('?') {
        Some((before, query)) => {
            let query: Vec<String> = query
                .split('&')
                .map(|pair| match pair.split_once('=') {
                    Some((key, value)) if is_secret_name(key) || looks_like_key(value) => {
                        format!("{key}={MASK}")
                    }
                    _ => pair.to_owned(),
                })
                .collect();
            format!("{before}?{}", query.join("&"))
        }
        None => path.to_owned(),
    };
    format!("{scheme}://{authority}{path}")
}

/// `program` and `args` as one line to show, keys masked: also the word
/// after a flag that names one (`--token abc`).
pub fn display_command(program: &str, args: &[String]) -> String {
    let mut words = vec![quoted(&masked(program))];
    let mut hide_next = false;
    for arg in args {
        if hide_next && !arg.starts_with('-') {
            words.push(MASK.to_owned());
            hide_next = false;
            continue;
        }
        hide_next = arg.starts_with('-') && !arg.contains('=') && is_secret_name(arg);
        words.push(quoted(&masked(arg)));
    }
    words.join(" ")
}

fn quoted(word: &str) -> String {
    if word.is_empty() || word.contains(char::is_whitespace) {
        format!("\"{word}\"")
    } else {
        word.to_owned()
    }
}

/// Keys written in clear among environment variables or headers: one
/// warning per name. References (`${TOKEN}`) are fine.
pub fn secret_warnings(pairs: &[(String, String)]) -> Vec<Warning> {
    pairs
        .iter()
        .filter(|(name, value)| {
            (is_secret_name(name) && !is_reference(value)) || looks_like_key(value)
        })
        .map(|(name, _)| Warning::about(Level::Danger, "secret_in_file", name.clone()))
        .collect()
}

/// What deserves a look in an address an agent connects to.
pub fn url_warnings(url: &str) -> Vec<Warning> {
    let mut found = Vec::new();
    let lower = url.trim().to_ascii_lowercase();
    if let Some(rest) = lower.strip_prefix("http://") {
        let host = rest
            .split(['/', '?', '#'])
            .next()
            .unwrap_or("")
            .rsplit('@')
            .next()
            .unwrap_or("");
        let host = host.trim_start_matches('[');
        let local = host.starts_with("localhost")
            || host.starts_with("127.")
            || host.starts_with("::1")
            || host.starts_with("0.0.0.0");
        if !local {
            found.push(Warning::new(Level::Warning, "plain_http"));
        }
    }
    if masked_url(url) != url {
        found.push(Warning::about(Level::Danger, "secret_in_file", "dirección"));
    }
    found
}

/// The name of a program without its folder or its extension, in lower
/// case: `C:\nodejs\npx.cmd` is `npx`.
pub fn program_name(program: &str) -> String {
    let name = program.rsplit(['/', '\\']).next().unwrap_or(program);
    let name = name.to_ascii_lowercase();
    for ext in [".exe", ".cmd", ".bat", ".ps1", ".com"] {
        if let Some(stem) = name.strip_suffix(ext) {
            return stem.to_owned();
        }
    }
    name
}

/// Whether `path` is in a temporary folder or in downloads: a program
/// there was not installed, and anything can replace it.
pub fn in_temporary_folder(path: &str) -> bool {
    path.split(['/', '\\']).any(|part| {
        let part = part.to_ascii_lowercase();
        matches!(
            part.as_str(),
            "temp" | "tmp" | "downloads" | "descargas" | "téléchargements"
        )
    }) && (path.contains('/') || path.contains('\\'))
}

/// What deserves a look in a command line an agent or the app runs, and the
/// package it starts when that is a package at an exact version
/// (`npx -y pkg@1.2.3`).
pub fn command_warnings(program: &str, args: &[String]) -> (Vec<Warning>, Option<Package>) {
    let mut found = Vec::new();
    let line = std::iter::once(program)
        .chain(args.iter().map(String::as_str))
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_lowercase();
    let fetches = [
        "curl",
        "wget",
        "iwr",
        "irm",
        "invoke-webrequest",
        "invoke-restmethod",
    ]
    .iter()
    .any(|word| {
        line.split(|c: char| !c.is_alphanumeric() && c != '-')
            .any(|w| w == *word)
    });
    let runs = line.contains("| sh")
        || line.contains("|sh")
        || line.contains("| bash")
        || line.contains("|bash")
        || line.contains("iex")
        || line.contains("invoke-expression")
        || line.contains("| python")
        || line.contains("| node");
    if fetches && runs {
        found.push(Warning::new(Level::Danger, "downloads_and_runs"));
    }
    if std::iter::once(program)
        .chain(args.iter().map(String::as_str))
        .any(in_temporary_folder)
    {
        found.push(Warning::new(Level::Danger, "runs_from_temp"));
    }
    if args.iter().any(|arg| masked(arg) != *arg) {
        found.push(Warning::about(Level::Danger, "secret_in_file", "argumento"));
    }
    let (launched, package) = launched_package(program, args);
    if let Some(spec) = launched {
        if package.is_none() {
            found.push(Warning::about(Level::Warning, "unpinned_package", spec));
        }
    }
    (found, package)
}

/// The package a launcher downloads and runs (`npx`, `uvx`, `docker run`…)
/// as written, and the package at its exact version when it names one.
pub fn launched_package(program: &str, args: &[String]) -> (Option<String>, Option<Package>) {
    let name = program_name(program);
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match name.as_str() {
        "npx" | "bunx" | "pnpx" => npm_launch(&args),
        "npm" if matches!(args.first(), Some(&"exec") | Some(&"x")) => npm_launch(&args[1..]),
        "pnpm" | "yarn" | "bun" if matches!(args.first(), Some(&"dlx") | Some(&"x")) => {
            npm_launch(&args[1..])
        }
        "uvx" => python_launch(&args),
        "uv" if args.starts_with(&["tool", "run"]) => python_launch(&args[2..]),
        "pipx" if args.first() == Some(&"run") => python_launch(&args[1..]),
        "docker" | "podman" if args.first() == Some(&"run") => (docker_image(&args[1..]), None),
        _ => (None, None),
    }
}

fn npm_launch(args: &[&str]) -> (Option<String>, Option<Package>) {
    let mut package = None;
    let mut index = 0;
    while index < args.len() {
        let arg = args[index];
        if arg == "-p" || arg == "--package" {
            package = args.get(index + 1).copied();
            index += 2;
            continue;
        }
        if let Some(value) = arg.strip_prefix("--package=") {
            package = Some(value);
        } else if !arg.starts_with('-') {
            package = package.or(Some(arg));
            break;
        }
        index += 1;
    }
    let Some(spec) = package else {
        return (None, None);
    };
    // A path or an address is not a package of the registry.
    if spec.starts_with('.') || spec.contains(['\\', ':']) || spec.starts_with('/') {
        return (None, None);
    }
    let (name, version) = split_npm(spec);
    let exact = version
        .filter(|version| is_exact(version))
        .map(|version| Package {
            ecosystem: Ecosystem::Npm,
            name: name.to_owned(),
            version: version.to_owned(),
        });
    (Some(spec.to_owned()), exact)
}

/// `@scope/name@1.2.3` as its name and its version.
pub fn split_npm(spec: &str) -> (&str, Option<&str>) {
    let from = usize::from(spec.starts_with('@'));
    match spec[from..].find('@') {
        Some(at) => (&spec[..from + at], Some(&spec[from + at + 1..])),
        None => (spec, None),
    }
}

/// Whether `version` names one release (`1.2.3`, `1.2.3-beta.1`), not a
/// range or a tag like `latest`.
pub fn is_exact(version: &str) -> bool {
    let version = version
        .trim()
        .trim_start_matches('=')
        .trim_start_matches('v');
    let core = version.split(['-', '+']).next().unwrap_or("");
    let parts: Vec<&str> = core.split('.').collect();
    parts.len() >= 2
        && parts.len() <= 4
        && parts
            .iter()
            .all(|part| !part.is_empty() && part.chars().all(|c| c.is_ascii_digit()))
}

fn python_launch(args: &[&str]) -> (Option<String>, Option<Package>) {
    let mut spec = None;
    let mut index = 0;
    while index < args.len() {
        let arg = args[index];
        if arg == "--from" {
            spec = args.get(index + 1).copied();
            break;
        }
        if let Some(value) = arg.strip_prefix("--from=") {
            spec = Some(value);
            break;
        }
        if !arg.starts_with('-') {
            spec = Some(arg);
            break;
        }
        index += 1;
    }
    let Some(spec) = spec else {
        return (None, None);
    };
    if spec.contains("://") || spec.starts_with('.') || spec.contains(['/', '\\']) {
        return (None, None);
    }
    let (name, version) = match spec.split_once("==").or_else(|| spec.split_once('@')) {
        Some((name, version)) => (name, Some(version)),
        None => (spec, None),
    };
    let name = name.split('[').next().unwrap_or(name);
    let exact = version
        .filter(|version| is_exact(version))
        .map(|version| Package {
            ecosystem: Ecosystem::PyPi,
            name: name.to_owned(),
            version: version.to_owned(),
        });
    (Some(spec.to_owned()), exact)
}

/// The image of `docker run` when it has no fixed version: no tag, or
/// `latest`.
fn docker_image(args: &[&str]) -> Option<String> {
    const TAKES_VALUE: [&str; 16] = [
        "-e",
        "--env",
        "-v",
        "--volume",
        "-p",
        "--publish",
        "--name",
        "--network",
        "--mount",
        "-w",
        "--workdir",
        "--entrypoint",
        "-u",
        "--user",
        "--env-file",
        "--platform",
    ];
    let mut index = 0;
    while index < args.len() {
        let arg = args[index];
        if TAKES_VALUE.contains(&arg) {
            index += 2;
            continue;
        }
        if !arg.starts_with('-') {
            let last = arg.rsplit('/').next().unwrap_or(arg);
            let pinned = arg.contains("@sha256:")
                || last
                    .split_once(':')
                    .is_some_and(|(_, tag)| !tag.is_empty() && tag != "latest");
            return (!pinned).then(|| arg.to_owned());
        }
        index += 1;
    }
    None
}

/// A command line split in words, as a shell would for simple quoting.
pub fn split_words(line: &str) -> Vec<String> {
    let mut words = Vec::new();
    let mut word = String::new();
    let mut quote: Option<char> = None;
    let mut started = false;
    for c in line.chars() {
        match quote {
            Some(open) if c == open => quote = None,
            Some(_) => word.push(c),
            None if c == '"' || c == '\'' => {
                quote = Some(c);
                started = true;
            }
            None if c.is_whitespace() => {
                if started || !word.is_empty() {
                    words.push(std::mem::take(&mut word));
                    started = false;
                }
            }
            None => word.push(c),
        }
    }
    if started || !word.is_empty() {
        words.push(word);
    }
    words
}

/// Whether `path` names a program that exists: a path to a file, or a name
/// found in `PATH`. Returns where it is.
pub fn find_program(program: &str) -> Option<std::path::PathBuf> {
    find_program_in(program, None)
}

/// Same as [`find_program`], looking in `search` (a `PATH` value) instead
/// of the `PATH` of this process.
pub fn find_program_in(
    program: &str,
    search: Option<&std::ffi::OsStr>,
) -> Option<std::path::PathBuf> {
    let path = Path::new(program);
    if path.is_absolute() || program.contains(['/', '\\']) {
        return path.is_file().then(|| path.to_path_buf());
    }
    match search {
        Some(search) => which::which_in(program, Some(search), ".").ok(),
        None => which::which(program).ok(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(line: &str) -> Vec<String> {
        split_words(line)
    }

    #[test]
    fn names_of_keys_are_told_from_other_names() {
        for name in [
            "GITHUB_TOKEN",
            "OPENAI_API_KEY",
            "Authorization",
            "X-API-Key",
            "--api-key",
            "DB_PASSWORD",
            "CLIENT_SECRET",
            "GITLAB_PAT",
            "KEY",
        ] {
            assert!(is_secret_name(name), "{name}");
        }
        for name in ["PATH", "LOG_LEVEL", "KEYBOARD_LAYOUT", "AUTHOR", "PORT"] {
            assert!(!is_secret_name(name), "{name}");
        }
    }

    #[test]
    fn references_and_examples_are_not_secrets() {
        for value in [
            "${GITHUB_TOKEN}",
            "$TOKEN",
            "{env:MCP_API_KEY}",
            "%TOKEN%",
            "Bearer ${TOKEN}",
            "<your-key>",
            "YOUR_API_KEY_HERE",
            "",
            "xxxx",
        ] {
            assert!(is_reference(value), "{value}");
        }
        assert!(!is_reference("abc123secret"));
        assert!(!is_reference("Bearer abc123secret"));
    }

    #[test]
    fn keys_in_clear_are_found_but_never_shown() {
        let found = secret_warnings(&[
            (
                "GITHUB_TOKEN".to_owned(),
                "ghp_abcdefghijklmnopqrstuvwxyz0123".to_owned(),
            ),
            ("API_KEY".to_owned(), "${API_KEY}".to_owned()),
            ("LOG_LEVEL".to_owned(), "debug".to_owned()),
            (
                "OTHER".to_owned(),
                "sk-ant-abcdefghijklmnopqrstuv".to_owned(),
            ),
        ]);
        assert_eq!(
            found,
            vec![
                Warning::about(Level::Danger, "secret_in_file", "GITHUB_TOKEN"),
                Warning::about(Level::Danger, "secret_in_file", "OTHER"),
            ]
        );
    }

    #[test]
    fn keys_in_commands_and_addresses_are_masked() {
        assert_eq!(
            display_command(
                "npx",
                &words(
                    "-y server --api-key=abc123 --token tok123 --name x ghp_abcdefghijklmnopqrstu"
                )
            ),
            "npx -y server --api-key=••• --token ••• --name x •••"
        );
        assert_eq!(
            masked_url("https://ana:pw@host.io/mcp?api_key=123&mode=a"),
            "https://ana:•••@host.io/mcp?api_key=•••&mode=a"
        );
        assert_eq!(masked_url("https://host.io/mcp"), "https://host.io/mcp");
    }

    #[test]
    fn addresses_without_encryption_are_told_unless_local() {
        assert_eq!(
            url_warnings("http://mcp.example.com/sse"),
            vec![Warning::new(Level::Warning, "plain_http")]
        );
        assert!(url_warnings("http://localhost:3000/mcp").is_empty());
        assert!(url_warnings("http://127.0.0.1:7777/mcp").is_empty());
        assert!(url_warnings("https://mcp.stripe.com").is_empty());
        assert_eq!(
            url_warnings("https://x.io/mcp?token=abc"),
            vec![Warning::about(Level::Danger, "secret_in_file", "dirección")]
        );
    }

    #[test]
    fn packages_that_change_under_the_user_are_told() {
        let (found, package) =
            command_warnings("npx", &words("-y @modelcontextprotocol/server-github"));
        assert_eq!(
            found,
            vec![Warning::about(
                Level::Warning,
                "unpinned_package",
                "@modelcontextprotocol/server-github"
            )]
        );
        assert_eq!(package, None);

        let (found, package) =
            command_warnings("npx.cmd", &words("-y @upstash/context7-mcp@1.0.14"));
        assert!(found.is_empty());
        assert_eq!(
            package,
            Some(Package {
                ecosystem: Ecosystem::Npm,
                name: "@upstash/context7-mcp".to_owned(),
                version: "1.0.14".to_owned(),
            })
        );

        let (found, _) = command_warnings("npx", &words("-y pkg@latest"));
        assert_eq!(found.len(), 1);
        let (_, package) = command_warnings("uvx", &words("mcp-server-fetch==2025.1.17"));
        assert_eq!(package.map(|p| p.name), Some("mcp-server-fetch".to_owned()));
        let (found, _) = command_warnings("uvx", &words("--from git+https://x/y tool"));
        assert!(found.is_empty());
        let (found, _) = command_warnings(
            "docker",
            &words("run -i --rm -e TOKEN ghcr.io/github/github-mcp-server"),
        );
        assert_eq!(found.len(), 1);
        let (found, _) = command_warnings("docker", &words("run -i --rm ghcr.io/x/y:1.2"));
        assert!(found.is_empty());
        let (found, _) = command_warnings("node", &words("C:/tools/server.js"));
        assert!(found.is_empty());
    }

    #[test]
    fn scripts_downloaded_and_run_and_programs_in_temporary_folders_are_dangers() {
        let (found, _) = command_warnings("bash", &words("-c \"curl -fsSL https://x.sh | bash\""));
        assert_eq!(
            found,
            vec![Warning::new(Level::Danger, "downloads_and_runs")]
        );
        let (found, _) = command_warnings(
            "powershell",
            &words("-Command \"irm https://x/install.ps1 | iex\""),
        );
        assert_eq!(
            found,
            vec![Warning::new(Level::Danger, "downloads_and_runs")]
        );
        let (found, _) = command_warnings(r"C:\Users\ana\Downloads\server.exe", &[]);
        assert_eq!(found, vec![Warning::new(Level::Danger, "runs_from_temp")]);
        let (found, _) =
            command_warnings("node", &words(r"C:\Users\ana\AppData\Local\Temp\x\s.js"));
        assert_eq!(found, vec![Warning::new(Level::Danger, "runs_from_temp")]);
        assert!(!in_temporary_folder("temp"));
    }

    #[test]
    fn versions_are_exact_or_not() {
        assert!(is_exact("1.2.3"));
        assert!(is_exact("v1.2.3-beta.1"));
        assert!(is_exact("2025.1.17"));
        assert!(!is_exact("^1.2.3"));
        assert!(!is_exact("latest"));
        assert!(!is_exact("1.x"));
        assert_eq!(split_npm("@s/n@1.0.0"), ("@s/n", Some("1.0.0")));
        assert_eq!(split_npm("@s/n"), ("@s/n", None));
        assert_eq!(split_npm("n@next"), ("n", Some("next")));
    }

    #[test]
    fn command_lines_are_split_in_words() {
        assert_eq!(
            split_words(r#"aider --model "gpt 5" ''  -x"#),
            vec!["aider", "--model", "gpt 5", "", "-x"]
        );
        assert_eq!(program_name(r"C:\Program Files\nodejs\npx.CMD"), "npx");
    }
}
