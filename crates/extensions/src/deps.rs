//! The libraries a project uses, read from its manifests and lock files:
//! `package.json` with `package-lock.json` (npm), `Cargo.toml` with
//! `Cargo.lock` (Rust), `composer.json` with `composer.lock` (PHP),
//! `requirements.txt` and `pyproject.toml` with `poetry.lock` or `uv.lock`
//! (Python) and `go.mod` (Go).
//!
//! The manifest says which libraries the project asks for; the lock file,
//! the exact versions in use, the ones they bring included. Only exact
//! versions can be checked against a database of vulnerabilities.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;

use crate::risk::is_exact;
use crate::{Dependency, Ecosystem, Level, Library, Package, Warning};

fn library(file: &str, ecosystem: Ecosystem) -> Library {
    Library {
        id: String::new(),
        file: file.to_owned(),
        ecosystem,
        direct: Vec::new(),
        total: 0,
        warnings: Vec::new(),
        packages: Vec::new(),
    }
}

fn dependency(name: &str, declared: Option<String>, dev: bool) -> Dependency {
    Dependency {
        name: name.to_owned(),
        declared,
        version: None,
        dev,
        warnings: Vec::new(),
    }
}

/// What deserves a look in what an npm manifest asks for.
fn npm_spec_warnings(spec: &str) -> Vec<Warning> {
    let lower = spec.trim().to_ascii_lowercase();
    let github_short = !lower.starts_with('@')
        && lower.matches('/').count() == 1
        && !lower.contains(':')
        && !lower.starts_with('.');
    if lower.starts_with("git")
        || lower.starts_with("github:")
        || lower.starts_with("gitlab:")
        || lower.starts_with("bitbucket:")
        || github_short
    {
        vec![Warning::about(Level::Warning, "git_dependency", spec)]
    } else if lower.starts_with("http://") || lower.starts_with("https://") {
        vec![Warning::about(
            Level::Warning,
            "url_dependency",
            crate::risk::masked_url(spec),
        )]
    } else if lower.starts_with("file:")
        || lower.starts_with("link:")
        || lower.starts_with("portal:")
    {
        vec![Warning::new(Level::Info, "path_dependency")]
    } else if matches!(lower.as_str(), "" | "*" | "latest" | "x" | "next") {
        vec![Warning::new(Level::Warning, "unpinned_dependency")]
    } else {
        Vec::new()
    }
}

/// The libraries of a `package.json`, with the versions of its
/// `package-lock.json` when there is one. `other_lock` names a lock file
/// of another package manager (`yarn.lock`), whose versions are not read.
pub fn npm(
    manifest: &str,
    lock: Option<&str>,
    other_lock: Option<&str>,
    file: &str,
) -> Result<Library, String> {
    let root: Value = serde_json::from_str(manifest).map_err(|error| error.to_string())?;
    let mut found = library(file, Ecosystem::Npm);
    for (section, dev) in [
        ("dependencies", false),
        ("optionalDependencies", false),
        ("devDependencies", true),
    ] {
        for (name, spec) in root
            .get(section)
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
        {
            let spec = spec.as_str().unwrap_or("").to_owned();
            let mut dep = dependency(name, Some(spec.clone()), dev);
            dep.warnings = npm_spec_warnings(&spec);
            found.direct.push(dep);
        }
    }

    let Some(lock) = lock else {
        match other_lock {
            Some(other) => found
                .warnings
                .push(Warning::about(Level::Info, "lock_not_read", other)),
            None if !found.direct.is_empty() => found
                .warnings
                .push(Warning::new(Level::Warning, "no_lockfile")),
            None => {}
        }
        return Ok(found);
    };
    let lock: Value =
        serde_json::from_str(lock).map_err(|error| format!("package-lock.json: {error}"))?;
    let mut versions: BTreeMap<String, String> = BTreeMap::new();
    let mut packages = BTreeSet::new();
    let mut scripts = BTreeSet::new();
    if let Some(entries) = lock.get("packages").and_then(Value::as_object) {
        for (key, entry) in entries {
            let Some(at) = key.rfind("node_modules/") else {
                continue;
            };
            if entry.get("link").and_then(Value::as_bool) == Some(true) {
                continue;
            }
            let name = &key[at + "node_modules/".len()..];
            let Some(version) = entry.get("version").and_then(Value::as_str) else {
                continue;
            };
            // Only the top copy of a library is the project's own.
            if !key[..at].contains("node_modules/") {
                versions.insert(name.to_owned(), version.to_owned());
            }
            if entry.get("hasInstallScript").and_then(Value::as_bool) == Some(true) {
                scripts.insert(name.to_owned());
            }
            if is_exact(version) {
                packages.insert((name.to_owned(), version.to_owned()));
            }
        }
    } else if let Some(deps) = lock.get("dependencies") {
        // Lock files of npm 6 nest the libraries.
        fn walk(
            deps: &Value,
            top: bool,
            versions: &mut BTreeMap<String, String>,
            packages: &mut BTreeSet<(String, String)>,
        ) {
            for (name, entry) in deps.as_object().into_iter().flatten() {
                if let Some(version) = entry.get("version").and_then(Value::as_str) {
                    if top {
                        versions.insert(name.clone(), version.to_owned());
                    }
                    if is_exact(version) {
                        packages.insert((name.clone(), version.to_owned()));
                    }
                }
                if let Some(inner) = entry.get("dependencies") {
                    walk(inner, false, versions, packages);
                }
            }
        }
        walk(deps, true, &mut versions, &mut packages);
    }
    for dep in &mut found.direct {
        dep.version = versions.get(&dep.name).cloned();
    }
    found.total = packages.len();
    found.packages = packages
        .into_iter()
        .map(|(name, version)| Package {
            ecosystem: Ecosystem::Npm,
            name,
            version,
        })
        .collect();
    if !scripts.is_empty() {
        let names: Vec<&str> = scripts.iter().take(5).map(String::as_str).collect();
        let more = scripts.len().saturating_sub(names.len());
        let detail = if more > 0 {
            format!("{} (+{more})", names.join(", "))
        } else {
            names.join(", ")
        };
        found
            .warnings
            .push(Warning::about(Level::Warning, "install_scripts", detail));
    }
    Ok(found)
}

/// The libraries of a `Cargo.toml`, with the versions of the `Cargo.lock`
/// of its workspace when there is one.
pub fn cargo(manifest: &str, lock: Option<&str>, file: &str) -> Result<Library, String> {
    let root: toml::Value = toml::from_str(manifest).map_err(|error| error.message().to_owned())?;
    let mut found = library(file, Ecosystem::Crates);
    let add = |table: Option<&toml::Value>, dev: bool, found: &mut Library| {
        for (name, spec) in table.and_then(toml::Value::as_table).into_iter().flatten() {
            let (declared, warnings) = match spec {
                toml::Value::String(version) => {
                    let warnings = if version.trim() == "*" {
                        vec![Warning::new(Level::Warning, "unpinned_dependency")]
                    } else {
                        Vec::new()
                    };
                    (Some(version.clone()), warnings)
                }
                toml::Value::Table(table) => {
                    let text = |key: &str| table.get(key).and_then(toml::Value::as_str);
                    if let Some(git) = text("git") {
                        (
                            Some(git.to_owned()),
                            vec![Warning::about(Level::Warning, "git_dependency", git)],
                        )
                    } else if text("path").is_some() {
                        // A crate of the same project.
                        continue;
                    } else if table.get("workspace").and_then(toml::Value::as_bool) == Some(true) {
                        (Some("workspace".to_owned()), Vec::new())
                    } else {
                        (text("version").map(str::to_owned), Vec::new())
                    }
                }
                _ => continue,
            };
            if found.direct.iter().any(|dep| dep.name == *name) {
                continue;
            }
            let mut dep = dependency(name, declared, dev);
            dep.warnings = warnings;
            found.direct.push(dep);
        }
    };
    for (section, dev) in [
        ("dependencies", false),
        ("build-dependencies", false),
        ("dev-dependencies", true),
    ] {
        add(root.get(section), dev, &mut found);
        for target in root
            .get("target")
            .and_then(toml::Value::as_table)
            .into_iter()
            .flat_map(|targets| targets.values())
        {
            add(target.get(section), dev, &mut found);
        }
    }
    add(
        root.get("workspace")
            .and_then(|workspace| workspace.get("dependencies")),
        false,
        &mut found,
    );

    let Some(lock) = lock else {
        if !found.direct.is_empty() {
            found
                .warnings
                .push(Warning::new(Level::Warning, "no_lockfile"));
        }
        return Ok(found);
    };
    let lock: toml::Value =
        toml::from_str(lock).map_err(|error| format!("Cargo.lock: {}", error.message()))?;
    let mut versions = BTreeMap::new();
    let mut packages = BTreeSet::new();
    for package in lock
        .get("package")
        .and_then(toml::Value::as_array)
        .into_iter()
        .flatten()
    {
        let text = |key: &str| package.get(key).and_then(toml::Value::as_str);
        let (Some(name), Some(version)) = (text("name"), text("version")) else {
            continue;
        };
        // Crates of the project itself have no source.
        let Some(source) = text("source") else {
            continue;
        };
        versions
            .entry(name.to_owned())
            .or_insert_with(|| version.to_owned());
        if source.starts_with("registry+https://github.com/rust-lang/crates.io-index")
            || source.starts_with("sparse+https://index.crates.io")
        {
            packages.insert((name.to_owned(), version.to_owned()));
        }
    }
    for dep in &mut found.direct {
        dep.version = versions.get(&dep.name).cloned();
    }
    found.total = versions.len();
    found.packages = packages
        .into_iter()
        .map(|(name, version)| Package {
            ecosystem: Ecosystem::Crates,
            name,
            version,
        })
        .collect();
    Ok(found)
}

/// The libraries of a `composer.json`, with the versions of its
/// `composer.lock` when there is one.
pub fn composer(manifest: &str, lock: Option<&str>, file: &str) -> Result<Library, String> {
    let root: Value = serde_json::from_str(manifest).map_err(|error| error.to_string())?;
    let mut found = library(file, Ecosystem::Packagist);
    for (section, dev) in [("require", false), ("require-dev", true)] {
        for (name, spec) in root
            .get(section)
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
        {
            // The language and its extensions are not libraries.
            if name == "php"
                || name.starts_with("ext-")
                || name.starts_with("lib-")
                || !name.contains('/')
            {
                continue;
            }
            let spec = spec.as_str().unwrap_or("").to_owned();
            let mut dep = dependency(name, Some(spec.clone()), dev);
            if spec.trim() == "*" || spec.starts_with("dev-") {
                dep.warnings
                    .push(Warning::new(Level::Warning, "unpinned_dependency"));
            }
            found.direct.push(dep);
        }
    }
    let Some(lock) = lock else {
        if !found.direct.is_empty() {
            found
                .warnings
                .push(Warning::new(Level::Warning, "no_lockfile"));
        }
        return Ok(found);
    };
    let lock: Value =
        serde_json::from_str(lock).map_err(|error| format!("composer.lock: {error}"))?;
    let mut versions = BTreeMap::new();
    let mut packages = BTreeSet::new();
    for section in ["packages", "packages-dev"] {
        for package in lock
            .get(section)
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            let text = |key: &str| package.get(key).and_then(Value::as_str);
            let (Some(name), Some(version)) = (text("name"), text("version")) else {
                continue;
            };
            let version = version.trim_start_matches('v');
            versions.insert(name.to_owned(), version.to_owned());
            if is_exact(version) {
                packages.insert((name.to_owned(), version.to_owned()));
            }
        }
    }
    for dep in &mut found.direct {
        dep.version = versions.get(&dep.name).cloned();
    }
    found.total = versions.len();
    found.packages = packages
        .into_iter()
        .map(|(name, version)| Package {
            ecosystem: Ecosystem::Packagist,
            name,
            version,
        })
        .collect();
    Ok(found)
}

/// A requirement of Python (PEP 508): its name, and what it asks for.
fn python_requirement(line: &str) -> Option<(String, String)> {
    let line = line.split(';').next()?.trim();
    let end = line
        .find(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-')))
        .unwrap_or(line.len());
    let name = &line[..end];
    if name.is_empty() {
        return None;
    }
    let mut rest = line[end..].trim();
    if rest.starts_with('[') {
        rest = rest
            .split_once(']')
            .map(|(_, after)| after.trim())
            .unwrap_or("");
    }
    Some((
        name.to_owned(),
        rest.trim_start_matches('(')
            .trim_end_matches(')')
            .trim()
            .to_owned(),
    ))
}

/// The same name as Python compares them: `Foo_Bar` is `foo-bar`.
fn python_name(name: &str) -> String {
    name.to_ascii_lowercase().replace(['_', '.'], "-")
}

fn python_dependency(name: &str, spec: &str, dev: bool) -> Dependency {
    let mut dep = dependency(name, (!spec.is_empty()).then(|| spec.to_owned()), dev);
    let lower = spec.to_ascii_lowercase();
    if let Some(url) = lower.strip_prefix('@') {
        let url = url.trim();
        dep.warnings.push(if url.starts_with("git+") {
            Warning::about(
                Level::Warning,
                "git_dependency",
                spec.trim_start_matches('@').trim(),
            )
        } else {
            Warning::about(
                Level::Warning,
                "url_dependency",
                crate::risk::masked_url(spec.trim_start_matches('@').trim()),
            )
        });
    } else if spec.is_empty() || spec == "*" {
        dep.warnings
            .push(Warning::new(Level::Warning, "unpinned_dependency"));
    } else if let Some(version) = spec.strip_prefix("===").or_else(|| spec.strip_prefix("==")) {
        if is_exact(version.trim()) && !version.contains(',') {
            dep.version = Some(version.trim().to_owned());
        }
    }
    dep
}

/// The libraries of a `requirements.txt`.
pub fn requirements(text: &str, file: &str) -> Library {
    let mut found = library(file, Ecosystem::PyPi);
    for line in text.lines() {
        let line = line.split(" #").next().unwrap_or("").trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let editable = line.strip_prefix("-e ").map(str::trim);
        let line = editable.unwrap_or(line);
        if line.starts_with('-') {
            continue;
        }
        let lower = line.to_ascii_lowercase();
        if lower.starts_with("git+") || lower.starts_with("http") || lower.starts_with('.') {
            let name = line.split("#egg=").nth(1).unwrap_or(line).to_owned();
            let mut dep = dependency(&name, Some(crate::risk::masked_url(line)), false);
            dep.warnings.push(if lower.starts_with("git+") {
                Warning::about(
                    Level::Warning,
                    "git_dependency",
                    crate::risk::masked_url(line),
                )
            } else if lower.starts_with('.') {
                Warning::new(Level::Info, "path_dependency")
            } else {
                Warning::about(
                    Level::Warning,
                    "url_dependency",
                    crate::risk::masked_url(line),
                )
            });
            found.direct.push(dep);
            continue;
        }
        if let Some((name, spec)) = python_requirement(line) {
            found.direct.push(python_dependency(&name, &spec, false));
        }
    }
    found.packages = found
        .direct
        .iter()
        .filter_map(|dep| {
            Some(Package {
                ecosystem: Ecosystem::PyPi,
                name: python_name(&dep.name),
                version: dep.version.clone()?,
            })
        })
        .collect();
    found.total = found.direct.len();
    found
}

/// The libraries of a `pyproject.toml`, with the versions of its lock
/// file (`poetry.lock` or `uv.lock`, both TOML) when there is one.
pub fn pyproject(manifest: &str, lock: Option<&str>, file: &str) -> Result<Library, String> {
    let root: toml::Value = toml::from_str(manifest).map_err(|error| error.message().to_owned())?;
    let mut found = library(file, Ecosystem::PyPi);
    let project = root.get("project");
    for line in project
        .and_then(|project| project.get("dependencies"))
        .and_then(toml::Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(toml::Value::as_str)
    {
        if let Some((name, spec)) = python_requirement(line) {
            found.direct.push(python_dependency(&name, &spec, false));
        }
    }
    let groups = project
        .and_then(|project| project.get("optional-dependencies"))
        .into_iter()
        .chain(root.get("dependency-groups"));
    for group in groups.filter_map(toml::Value::as_table) {
        for line in group
            .values()
            .filter_map(toml::Value::as_array)
            .flatten()
            .filter_map(toml::Value::as_str)
        {
            if let Some((name, spec)) = python_requirement(line) {
                found.direct.push(python_dependency(&name, &spec, true));
            }
        }
    }
    let poetry = root.get("tool").and_then(|tool| tool.get("poetry"));
    let mut poetry_tables = vec![(poetry.and_then(|poetry| poetry.get("dependencies")), false)];
    for group in poetry
        .and_then(|poetry| poetry.get("group"))
        .and_then(toml::Value::as_table)
        .into_iter()
        .flat_map(|groups| groups.values())
    {
        poetry_tables.push((group.get("dependencies"), true));
    }
    for (table, dev) in poetry_tables {
        for (name, spec) in table.and_then(toml::Value::as_table).into_iter().flatten() {
            if name == "python" {
                continue;
            }
            let dep = match spec {
                toml::Value::String(spec) => {
                    let spec = spec.trim();
                    // Poetry writes an exact version without `==`.
                    let spec = if is_exact(spec) {
                        format!("=={spec}")
                    } else {
                        spec.to_owned()
                    };
                    python_dependency(name, &spec, dev)
                }
                toml::Value::Table(table) => {
                    let text = |key: &str| table.get(key).and_then(toml::Value::as_str);
                    if let Some(git) = text("git") {
                        let mut dep = dependency(name, Some(git.to_owned()), dev);
                        dep.warnings
                            .push(Warning::about(Level::Warning, "git_dependency", git));
                        dep
                    } else if text("path").is_some() {
                        continue;
                    } else {
                        python_dependency(name, text("version").unwrap_or(""), dev)
                    }
                }
                _ => continue,
            };
            found.direct.push(dep);
        }
    }

    let Some(lock) = lock else {
        if found.direct.iter().any(|dep| dep.version.is_none()) {
            found
                .warnings
                .push(Warning::new(Level::Warning, "no_lockfile"));
        }
        found.packages = found
            .direct
            .iter()
            .filter_map(|dep| {
                Some(Package {
                    ecosystem: Ecosystem::PyPi,
                    name: python_name(&dep.name),
                    version: dep.version.clone()?,
                })
            })
            .collect();
        found.total = found.direct.len();
        return Ok(found);
    };
    let lock: toml::Value =
        toml::from_str(lock).map_err(|error| format!("lock: {}", error.message()))?;
    let mut versions = BTreeMap::new();
    let mut packages = BTreeSet::new();
    for package in lock
        .get("package")
        .and_then(toml::Value::as_array)
        .into_iter()
        .flatten()
    {
        let text = |key: &str| package.get(key).and_then(toml::Value::as_str);
        let (Some(name), Some(version)) = (text("name"), text("version")) else {
            continue;
        };
        let source = package.get("source");
        let local = source.is_some_and(|source| {
            ["git", "path", "directory", "editable", "virtual"]
                .iter()
                .any(|key| source.get(*key).is_some())
                || matches!(
                    source.get("type").and_then(toml::Value::as_str),
                    Some("git") | Some("directory") | Some("file")
                )
        });
        versions.insert(python_name(name), version.to_owned());
        if !local && is_exact(version) {
            packages.insert((python_name(name), version.to_owned()));
        }
    }
    for dep in &mut found.direct {
        if let Some(version) = versions.get(&python_name(&dep.name)) {
            dep.version = Some(version.clone());
        }
    }
    found.total = versions.len();
    found.packages = packages
        .into_iter()
        .map(|(name, version)| Package {
            ecosystem: Ecosystem::PyPi,
            name,
            version,
        })
        .collect();
    Ok(found)
}

/// The modules of a `go.mod`: those it needs directly, and with them (as
/// `// indirect`) those they bring.
pub fn gomod(text: &str, file: &str) -> Library {
    let mut found = library(file, Ecosystem::Go);
    let mut in_block = false;
    let mut packages = BTreeSet::new();
    for line in text.lines() {
        let line = line.trim();
        let body = if in_block {
            if line == ")" {
                in_block = false;
                continue;
            }
            line
        } else if line == "require (" {
            in_block = true;
            continue;
        } else if let Some(rest) = line.strip_prefix("require ") {
            rest
        } else {
            continue;
        };
        let indirect = body.contains("// indirect");
        let body = body.split("//").next().unwrap_or("").trim();
        let mut words = body.split_whitespace();
        let (Some(module), Some(version)) = (words.next(), words.next()) else {
            continue;
        };
        let bare = version.trim_start_matches('v');
        packages.insert((module.to_owned(), bare.to_owned()));
        if !indirect {
            let mut dep = dependency(module, Some(version.to_owned()), false);
            dep.version = Some(version.to_owned());
            found.direct.push(dep);
        }
    }
    found.total = packages.len();
    found.packages = packages
        .into_iter()
        .map(|(name, version)| Package {
            ecosystem: Ecosystem::Go,
            name,
            version,
        })
        .collect();
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn codes(warnings: &[Warning]) -> Vec<&'static str> {
        warnings.iter().map(|warning| warning.code).collect()
    }

    #[test]
    fn npm_versions_come_from_the_lock_file() {
        let found = npm(
            r#"{
              "dependencies": { "react": "^19.0.0", "left": "github:someone/left", "local": "file:../x", "any": "*" },
              "devDependencies": { "vite": "^8.0.0" }
            }"#,
            Some(
                r#"{ "lockfileVersion": 3, "packages": {
                  "": { "name": "app" },
                  "node_modules/react": { "version": "19.2.0" },
                  "node_modules/vite": { "version": "8.3.7", "dev": true },
                  "node_modules/esbuild": { "version": "0.25.0", "hasInstallScript": true },
                  "node_modules/vite/node_modules/react": { "version": "18.0.0" },
                  "node_modules/local": { "link": true },
                  "packages/a": { "version": "1.0.0" }
                }}"#,
            ),
            None,
            "package.json",
        )
        .unwrap();
        let react = found.direct.iter().find(|dep| dep.name == "react").unwrap();
        assert_eq!(react.version.as_deref(), Some("19.2.0"));
        assert!(
            found
                .direct
                .iter()
                .find(|dep| dep.name == "vite")
                .unwrap()
                .dev
        );
        assert_eq!(
            codes(
                &found
                    .direct
                    .iter()
                    .find(|dep| dep.name == "left")
                    .unwrap()
                    .warnings
            ),
            ["git_dependency"]
        );
        assert_eq!(
            codes(
                &found
                    .direct
                    .iter()
                    .find(|dep| dep.name == "local")
                    .unwrap()
                    .warnings
            ),
            ["path_dependency"]
        );
        assert_eq!(
            codes(
                &found
                    .direct
                    .iter()
                    .find(|dep| dep.name == "any")
                    .unwrap()
                    .warnings
            ),
            ["unpinned_dependency"]
        );
        assert_eq!(found.total, 4);
        assert_eq!(
            found.warnings,
            vec![Warning::about(Level::Warning, "install_scripts", "esbuild")]
        );
        assert!(found
            .packages
            .iter()
            .any(|p| p.name == "react" && p.version == "18.0.0"));
    }

    #[test]
    fn npm_without_a_lock_file_says_so() {
        let found = npm(
            r#"{ "dependencies": { "a": "^1.0.0" } }"#,
            None,
            None,
            "package.json",
        )
        .unwrap();
        assert_eq!(codes(&found.warnings), ["no_lockfile"]);
        let found = npm(
            r#"{ "dependencies": { "a": "^1.0.0" } }"#,
            None,
            Some("yarn.lock"),
            "package.json",
        )
        .unwrap();
        assert_eq!(
            found.warnings,
            vec![Warning::about(Level::Info, "lock_not_read", "yarn.lock")]
        );
        let found = npm(
            r#"{ "dependencies": { "a": "^1.0.0" } }"#,
            Some(r#"{ "lockfileVersion": 1, "dependencies": { "a": { "version": "1.2.0", "dependencies": { "b": { "version": "2.0.0" } } } } }"#),
            None,
            "package.json",
        )
        .unwrap();
        assert_eq!(found.direct[0].version.as_deref(), Some("1.2.0"));
        assert_eq!(found.total, 2);
        assert!(npm("not json", None, None, "package.json").is_err());
    }

    #[test]
    fn rust_crates_come_from_cargo_lock_and_crates_of_the_project_are_left_out() {
        let found = cargo(
            r#"
[package]
name = "app"
[dependencies]
serde = { version = "1", features = ["derive"] }
local = { path = "../local" }
fork = { git = "https://github.com/me/fork" }
shared = { workspace = true }
[target.'cfg(windows)'.dependencies]
windows = "0.62"
[dev-dependencies]
tempfile = "3"
"#,
            Some(
                r#"
version = 4
[[package]]
name = "app"
version = "0.1.0"
[[package]]
name = "serde"
version = "1.0.228"
source = "registry+https://github.com/rust-lang/crates.io-index"
[[package]]
name = "fork"
version = "0.2.0"
source = "git+https://github.com/me/fork#abc"
[[package]]
name = "windows"
version = "0.62.2"
source = "registry+https://github.com/rust-lang/crates.io-index"
"#,
            ),
            "Cargo.toml",
        )
        .unwrap();
        let mut names: Vec<&str> = found.direct.iter().map(|dep| dep.name.as_str()).collect();
        names.sort();
        assert_eq!(names, ["fork", "serde", "shared", "tempfile", "windows"]);
        let by = |name: &str| found.direct.iter().find(|dep| dep.name == name).unwrap();
        assert_eq!(by("serde").version.as_deref(), Some("1.0.228"));
        assert_eq!(codes(&by("fork").warnings), ["git_dependency"]);
        assert_eq!(found.total, 3);
        assert_eq!(found.packages.len(), 2);
        assert!(by("tempfile").dev);
    }

    #[test]
    fn php_libraries_come_from_composer_lock() {
        let found = composer(
            r#"{ "require": { "php": ">=8.1", "ext-json": "*", "laravel/framework": "^11.0", "acme/x": "dev-main" }, "require-dev": { "phpunit/phpunit": "^11" } }"#,
            Some(r#"{ "packages": [ { "name": "laravel/framework", "version": "v11.9.2" } ], "packages-dev": [ { "name": "phpunit/phpunit", "version": "11.2.0" } ] }"#),
            "composer.json",
        )
        .unwrap();
        assert_eq!(found.direct.len(), 3);
        let by = |name: &str| found.direct.iter().find(|dep| dep.name == name).unwrap();
        assert_eq!(by("laravel/framework").version.as_deref(), Some("11.9.2"));
        assert_eq!(codes(&by("acme/x").warnings), ["unpinned_dependency"]);
        assert!(by("phpunit/phpunit").dev);
        assert_eq!(found.packages.len(), 2);
        assert_eq!(found.packages[0].ecosystem, Ecosystem::Packagist);
    }

    #[test]
    fn python_requirements_with_exact_versions_can_be_checked() {
        let found = requirements(
            "# app\nrequests==2.32.3\nDjango>=5.0\nflask\nnumpy[extra]==2.1.0 ; python_version>'3.9'\n-e git+https://github.com/me/lib#egg=lib\n-r other.txt\n",
            "requirements.txt",
        );
        let names: Vec<&str> = found.direct.iter().map(|dep| dep.name.as_str()).collect();
        assert_eq!(names, ["requests", "Django", "flask", "numpy", "lib"]);
        assert_eq!(found.direct[0].version.as_deref(), Some("2.32.3"));
        assert_eq!(found.direct[1].version, None);
        assert_eq!(codes(&found.direct[2].warnings), ["unpinned_dependency"]);
        assert_eq!(codes(&found.direct[4].warnings), ["git_dependency"]);
        assert_eq!(found.packages.len(), 2);
    }

    #[test]
    fn pyproject_versions_come_from_its_lock_file() {
        let found = pyproject(
            r#"
[project]
dependencies = ["httpx>=0.27", "My_Lib==1.0.0", "fork @ git+https://github.com/me/fork"]
[dependency-groups]
dev = ["pytest>=8"]
[tool.poetry.dependencies]
python = "^3.12"
rich = "13.7.1"
"#,
            Some(
                r#"
[[package]]
name = "httpx"
version = "0.28.1"
[[package]]
name = "my-lib"
version = "1.0.0"
[[package]]
name = "fork"
version = "0.1.0"
source = { git = "https://github.com/me/fork" }
"#,
            ),
            "pyproject.toml",
        )
        .unwrap();
        let httpx = found.direct.iter().find(|dep| dep.name == "httpx").unwrap();
        assert_eq!(httpx.version.as_deref(), Some("0.28.1"));
        assert!(
            found
                .direct
                .iter()
                .find(|dep| dep.name == "pytest")
                .unwrap()
                .dev
        );
        assert_eq!(
            found
                .direct
                .iter()
                .find(|dep| dep.name == "rich")
                .unwrap()
                .version
                .as_deref(),
            Some("13.7.1")
        );
        assert_eq!(
            codes(
                &found
                    .direct
                    .iter()
                    .find(|dep| dep.name == "fork")
                    .unwrap()
                    .warnings
            ),
            ["git_dependency"]
        );
        assert_eq!(found.packages.len(), 2);
    }

    #[test]
    fn go_modules_tell_direct_from_indirect() {
        let found = gomod(
            "module example.com/app\n\ngo 1.22\n\nrequire github.com/a/b v1.2.3\n\nrequire (\n\tgolang.org/x/net v0.30.0 // indirect\n\tgithub.com/c/d v0.1.0\n)\n",
            "go.mod",
        );
        let names: Vec<&str> = found.direct.iter().map(|dep| dep.name.as_str()).collect();
        assert_eq!(names, ["github.com/a/b", "github.com/c/d"]);
        assert_eq!(found.total, 3);
        assert!(found
            .packages
            .iter()
            .any(|p| p.name == "golang.org/x/net" && p.version == "0.30.0"));
    }
}
