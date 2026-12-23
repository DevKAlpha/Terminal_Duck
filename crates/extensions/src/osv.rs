//! Questions for OSV (osv.dev), the open database of vulnerabilities that
//! gathers GitHub's, RustSec's, PyPI's and others: which of these packages,
//! at these exact versions, have known vulnerabilities. Only the name, the
//! ecosystem and the version of each package are sent.

use serde::Serialize;
use serde_json::{json, Value};

use crate::Package;

/// Where the questions go: one request for many packages.
pub const BATCH_URL: &str = "https://api.osv.dev/v1/querybatch";
/// Packages per request; the database takes up to 1000.
pub const MAX_PER_BATCH: usize = 1000;
/// Vulnerabilities whose details are fetched. The rest show their id.
pub const MAX_DETAILS: usize = 60;

/// The address of the details of vulnerability `id`, if it looks like one.
pub fn details_url(id: &str) -> Option<String> {
    is_vuln_id(id).then(|| format!("https://api.osv.dev/v1/vulns/{id}"))
}

/// The page of vulnerability `id` for people.
pub fn page_url(id: &str) -> Option<String> {
    is_vuln_id(id).then(|| format!("https://osv.dev/vulnerability/{id}"))
}

/// Ids look like `GHSA-xxxx-xxxx-xxxx`, `RUSTSEC-2024-0001`, `CVE-2024-1`,
/// `PYSEC-2024-1`, `GO-2024-1`. Nothing else goes into an address.
pub fn is_vuln_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':'))
}

/// The body of one request about `packages`.
pub fn batch_body(packages: &[Package]) -> Value {
    json!({
        "queries": packages
            .iter()
            .map(|package| json!({
                "package": { "name": package.name, "ecosystem": package.ecosystem.osv_name() },
                "version": package.version,
            }))
            .collect::<Vec<_>>()
    })
}

/// The ids of the vulnerabilities of each package asked about, in the same
/// order as the questions.
pub fn batch_ids(response: &Value, asked: usize) -> Result<Vec<Vec<String>>, String> {
    let results = response
        .get("results")
        .and_then(Value::as_array)
        .ok_or("the answer has no results")?;
    if results.len() != asked {
        return Err(format!("{} answers for {asked} questions", results.len()));
    }
    Ok(results
        .iter()
        .map(|result| {
            result
                .get("vulns")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter_map(|vuln| vuln.get("id")?.as_str())
                .filter(|id| is_vuln_id(id))
                .map(str::to_owned)
                .collect()
        })
        .collect())
}

/// One known vulnerability of a package.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Vuln {
    pub id: String,
    pub summary: Option<String>,
    /// `critical`, `high`, `moderate` or `low`, when the database says.
    pub severity: Option<String>,
    /// The versions that fix it, as the database lists them.
    pub fixed: Vec<String>,
    /// Other names of it, such as its `CVE-…`.
    pub aliases: Vec<String>,
}

impl Vuln {
    /// What is known without its details: its id.
    pub fn bare(id: &str) -> Self {
        Self {
            id: id.to_owned(),
            summary: None,
            severity: None,
            fixed: Vec::new(),
            aliases: Vec::new(),
        }
    }
}

/// What the details of a vulnerability say about it, for `package`.
pub fn vuln_of(detail: &Value, package: &Package) -> Vuln {
    let id = detail
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    let summary = detail
        .get("summary")
        .and_then(Value::as_str)
        .or_else(|| detail.get("details").and_then(Value::as_str))
        .map(|text| {
            let line = text.lines().next().unwrap_or("").trim();
            line.chars().take(200).collect::<String>()
        })
        .filter(|text| !text.is_empty());
    let severity = detail
        .pointer("/database_specific/severity")
        .and_then(Value::as_str)
        .map(str::to_ascii_lowercase)
        .map(|severity| {
            if severity == "medium" {
                "moderate".to_owned()
            } else {
                severity
            }
        })
        .filter(|severity| ["critical", "high", "moderate", "low"].contains(&severity.as_str()));
    let mut fixed = Vec::new();
    for affected in detail
        .get("affected")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        let name = affected.pointer("/package/name").and_then(Value::as_str);
        if name.is_some_and(|name| !name.eq_ignore_ascii_case(&package.name)) {
            continue;
        }
        for range in affected
            .get("ranges")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            for event in range
                .get("events")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                if let Some(version) = event.get("fixed").and_then(Value::as_str) {
                    if !fixed.iter().any(|known| known == version) && fixed.len() < 4 {
                        fixed.push(version.to_owned());
                    }
                }
            }
        }
    }
    let aliases = detail
        .get("aliases")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .filter(|alias| is_vuln_id(alias))
        .take(12)
        .map(str::to_owned)
        .collect();
    Vuln {
        id,
        summary,
        severity,
        fixed,
        aliases,
    }
}

/// `vulns` with each vulnerability once: databases publish the same one
/// under their own ids (`GHSA-…` and `PYSEC-…`), naming each other as
/// aliases. The one that says how bad it is stays; the worst come first.
pub fn dedupe(mut vulns: Vec<Vuln>) -> Vec<Vuln> {
    let rank = |vuln: &Vuln| match vuln.severity.as_deref() {
        Some("critical") => 0,
        Some("high") => 1,
        Some("moderate") => 2,
        Some("low") => 3,
        _ => 4,
    };
    vulns.sort_by_key(|vuln| (rank(vuln), vuln.summary.is_none()));
    let mut kept: Vec<Vuln> = Vec::new();
    for vuln in vulns {
        let names = || std::iter::once(&vuln.id).chain(&vuln.aliases);
        let known = kept
            .iter()
            .any(|other| names().any(|name| *name == other.id || other.aliases.contains(name)));
        if !known {
            kept.push(vuln);
        }
    }
    kept
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ecosystem;

    fn package(name: &str, version: &str) -> Package {
        Package {
            ecosystem: Ecosystem::Npm,
            name: name.to_owned(),
            version: version.to_owned(),
        }
    }

    #[test]
    fn one_request_asks_about_many_packages() {
        let body = batch_body(&[package("lodash", "4.17.20")]);
        assert_eq!(
            body,
            json!({ "queries": [{ "package": { "name": "lodash", "ecosystem": "npm" }, "version": "4.17.20" }] })
        );
        let ids = batch_ids(
            &json!({ "results": [{ "vulns": [{ "id": "GHSA-35jh-r3h4-6jhm", "modified": "x" }, { "id": "bad id/../" }] }, {}] }),
            2,
        )
        .unwrap();
        assert_eq!(ids, vec![vec!["GHSA-35jh-r3h4-6jhm".to_owned()], vec![]]);
        assert!(batch_ids(&json!({ "results": [] }), 1).is_err());
        assert!(batch_ids(&json!({}), 0).is_err());
    }

    #[test]
    fn the_details_say_how_bad_and_what_fixes_it() {
        let vuln = vuln_of(
            &json!({
                "id": "GHSA-35jh-r3h4-6jhm",
                "summary": "Command Injection in lodash",
                "aliases": ["CVE-2021-23337"],
                "database_specific": { "severity": "HIGH" },
                "affected": [
                    { "package": { "name": "lodash", "ecosystem": "npm" },
                      "ranges": [{ "type": "SEMVER", "events": [{ "introduced": "0" }, { "fixed": "4.17.21" }] }] },
                    { "package": { "name": "lodash-es", "ecosystem": "npm" },
                      "ranges": [{ "events": [{ "fixed": "9.9.9" }] }] }
                ]
            }),
            &package("lodash", "4.17.20"),
        );
        assert_eq!(vuln.severity.as_deref(), Some("high"));
        assert_eq!(vuln.fixed, vec!["4.17.21"]);
        assert_eq!(vuln.aliases, vec!["CVE-2021-23337"]);
        assert_eq!(vuln.summary.as_deref(), Some("Command Injection in lodash"));
        let plain = vuln_of(
            &json!({ "id": "RUSTSEC-2024-1", "details": "First line.\nMore." }),
            &package("x", "1.0.0"),
        );
        assert_eq!(plain.summary.as_deref(), Some("First line."));
        assert_eq!(plain.severity, None);
    }

    #[test]
    fn the_same_vulnerability_under_two_ids_is_shown_once() {
        let vuln = |id: &str, severity: Option<&str>, aliases: &[&str]| Vuln {
            id: id.to_owned(),
            summary: Some(id.to_owned()),
            severity: severity.map(str::to_owned),
            fixed: Vec::new(),
            aliases: aliases.iter().map(|alias| alias.to_string()).collect(),
        };
        let kept = dedupe(vec![
            vuln(
                "PYSEC-2018-28",
                None,
                &["CVE-2018-18074", "GHSA-x84v-xcm2-53pg"],
            ),
            vuln("GHSA-x84v-xcm2-53pg", Some("high"), &["CVE-2018-18074"]),
            vuln("GHSA-low", Some("low"), &[]),
            vuln("GHSA-crit", Some("critical"), &[]),
        ]);
        let ids: Vec<&str> = kept.iter().map(|vuln| vuln.id.as_str()).collect();
        assert_eq!(ids, ["GHSA-crit", "GHSA-x84v-xcm2-53pg", "GHSA-low"]);
    }

    #[test]
    fn only_ids_go_into_addresses() {
        assert_eq!(
            details_url("GHSA-35jh-r3h4-6jhm").as_deref(),
            Some("https://api.osv.dev/v1/vulns/GHSA-35jh-r3h4-6jhm")
        );
        assert_eq!(details_url("../x"), None);
        assert_eq!(page_url("a b"), None);
    }
}
