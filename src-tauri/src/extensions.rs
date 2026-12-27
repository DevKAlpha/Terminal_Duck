//! The «Extensiones» tab of the side panel: what the user added from third
//! parties (MCP servers, plugins, skills, hooks, what was added to the app,
//! the libraries of a project), what deserves a look in it and, when the
//! user asks, whether an MCP server answers and which packages have known
//! vulnerabilities.
//!
//! A scan only reads files. Starting a server, reaching its address and
//! asking the database of vulnerabilities happen only on a click. The
//! window names what it wants by the ids of the last scan: commands,
//! addresses, keys and paths stay here. Nothing here changes a file of an
//! agent.

use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;
use term_lang::{tr, trf};

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;
use term_config::{autopilot_files_path, AutopilotFiles};
use term_extensions::mcp::Transport;
use term_extensions::osv::{self, Vuln};
use term_extensions::probe::{self, expand, Probe, ProbeSpec, Reply};
use term_extensions::risk::find_program_in;
use term_extensions::scan::{AppParts, Places, Report, Scan};
use term_extensions::Package;

use crate::state::{AppState, Whereabouts};

/// The last scan, whose ids the window names.
#[derive(Default)]
pub struct Extensions {
    last: Mutex<Option<Scan>>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn gone() -> &'static str {
    tr!(
        "Ese elemento ya no está en la lista. Revisa de nuevo.",
        "That item is no longer on the list. Check again."
    )
}

/// Reads what the user added, for the project `project_id` or, without
/// one, for the folder of terminal `id`. Only files are read.
#[tauri::command(async)]
pub fn extensions_scan(
    state: State<'_, AppState>,
    extensions: State<'_, Extensions>,
    project_id: Option<String>,
    id: Option<u32>,
) -> Result<Report, String> {
    let home = dirs::home_dir();
    let env = |name: &str| std::env::var(name).ok();
    let workspace = state.workspace();
    let project = project_id.as_deref().and_then(|wanted| {
        workspace
            .projects
            .iter()
            .find(|project| project.id == wanted)
    });
    let folder = match project {
        Some(project) => Some(PathBuf::from(&project.path)).filter(|folder| folder.is_dir()),
        // The home folder is no project: its subfolders are everything.
        None => id
            .and_then(|id| match state.places.get(id) {
                Some(Whereabouts::Local(folder)) => Some(folder),
                _ => None,
            })
            .filter(|folder| Some(folder) != home.as_ref()),
    };
    let mut places = Places::usual(home, &env, folder);
    places.search_path = term_tools::fresh_path();

    let mut rules = Vec::new();
    if let Some(list) = autopilot_files_path() {
        let files = AutopilotFiles::load(&list);
        if let Some(file) = files.get("general") {
            rules.push(("General".to_owned(), PathBuf::from(file)));
        }
        if let Some(project) = project {
            if let Some(file) = files.get(&project.id) {
                rules.push((project.name.clone(), PathBuf::from(file)));
            }
        }
    }

    let search = places.search_path.as_deref();
    let mut programs: Vec<(String, PathBuf)> = Vec::new();
    let agents = term_tools::detect_agents()
        .into_iter()
        .filter(|agent| agent.installed)
        .map(|agent| (agent.name, agent.command));
    let tools = term_tools::detect()
        .into_iter()
        .filter(|tool| tool.installed)
        .filter_map(|tool| Some((tool.name, *tool.commands.first()?)));
    for (name, command) in agents.chain(tools) {
        let Some(path) = find_program_in(command, search) else {
            continue;
        };
        if !programs.iter().any(|(_, known)| *known == path) {
            programs.push((name.to_owned(), path));
        }
    }

    let config = state.config();
    let app = AppParts {
        own_servers: [
            (term_browser::SERVER_NAME, std::env::current_exe().ok()),
            ("duckbord", duckbord_mcp::system::own_program().ok()),
        ]
        .into_iter()
        .filter_map(|(name, program)| Some((name.to_owned(), program?)))
        .collect(),
        config_file: state.config_path().cloned(),
        menu: config
            .agents
            .iter()
            .map(|agent| (agent.name.clone(), agent.command.clone()))
            .collect(),
        background: Some(config.background.image.clone()),
        rules,
        programs,
    };
    let scan = term_extensions::scan::scan(&places, &app, &env);
    let report = scan.report.clone();
    *lock(&extensions.last) = Some(scan);
    Ok(report)
}

/// Shows the file that declares item `item_id` selected in its folder.
/// It is never opened with its program.
#[tauri::command]
pub fn extensions_reveal(
    app: AppHandle,
    extensions: State<'_, Extensions>,
    item_id: String,
) -> Result<(), String> {
    let file = lock(&extensions.last)
        .as_ref()
        .and_then(|scan| scan.private.get(&item_id)?.file.clone())
        .ok_or_else(gone)?;
    if !file.exists() {
        return Err(tr!("El archivo ya no existe.", "The file no longer exists.").to_owned());
    }
    app.opener()
        .reveal_item_in_dir(&file)
        .map_err(|error| error.to_string())
}

/// Tries MCP server `item_id` as its agent would: starts its program (or
/// reaches its address), says hello and asks for its tools. Then it is
/// stopped.
#[tauri::command]
pub async fn extensions_probe(
    extensions: State<'_, Extensions>,
    item_id: String,
) -> Result<Probe, String> {
    let spec = lock(&extensions.last)
        .as_ref()
        .and_then(|scan| scan.private.get(&item_id)?.probe.clone())
        .ok_or_else(gone)?;
    match spec.transport.clone() {
        Transport::Stdio { command, args, env } => {
            tauri::async_runtime::spawn_blocking(move || stdio::probe(&spec, &command, &args, &env))
                .await
                .map_err(|error| error.to_string())
        }
        Transport::Http { url, headers, sse } => Ok(http::probe(&spec, &url, &headers, sse).await),
    }
}

/// The packages of a library or an item that have known vulnerabilities.
#[derive(Debug, Serialize)]
pub struct Affected {
    name: String,
    version: String,
    vulns: Vec<Vuln>,
}

#[derive(Debug, Serialize)]
pub struct VulnReport {
    /// Packages asked about.
    checked: usize,
    /// By the id of a library or an item, its packages with known
    /// vulnerabilities.
    found: BTreeMap<String, Vec<Affected>>,
    /// Vulnerabilities shown only by their id: there were too many to
    /// fetch the details of every one.
    without_details: usize,
}

/// Every package of the last scan at an exact version, once, with the ids
/// of the libraries and items it belongs to.
fn packages_of(scan: &Scan) -> Vec<(Package, Vec<String>)> {
    let mut found: Vec<(Package, Vec<String>)> = Vec::new();
    let mut index: HashMap<Package, usize> = HashMap::new();
    let owned = scan
        .report
        .libraries
        .iter()
        .flat_map(|library| library.packages.iter().map(move |p| (p, &library.id)))
        .chain(
            scan.private
                .iter()
                .flat_map(|(id, private)| private.packages.iter().map(move |p| (p, id))),
        );
    for (package, owner) in owned {
        match index.get(package) {
            Some(&at) => {
                if !found[at].1.contains(owner) {
                    found[at].1.push(owner.clone());
                }
            }
            None => {
                index.insert(package.clone(), found.len());
                found.push((package.clone(), vec![owner.clone()]));
            }
        }
    }
    found
}

/// Asks OSV which packages of the last scan have known vulnerabilities.
/// Only the name, the ecosystem and the version of each package are sent.
#[tauri::command]
pub async fn extensions_vulns(extensions: State<'_, Extensions>) -> Result<VulnReport, String> {
    let packages = lock(&extensions.last)
        .as_ref()
        .map(packages_of)
        .ok_or("Revisa primero lo instalado.")?;
    ask_osv(packages).await
}

async fn ask_osv(packages: Vec<(Package, Vec<String>)>) -> Result<VulnReport, String> {
    let client = http::client(Duration::from_secs(30))?;
    let mut ids: Vec<Vec<String>> = Vec::with_capacity(packages.len());
    let list: Vec<Package> = packages
        .iter()
        .map(|(package, _)| package.clone())
        .collect();
    for chunk in list.chunks(osv::MAX_PER_BATCH) {
        let response = client
            .post(osv::BATCH_URL)
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(osv::batch_body(chunk).to_string())
            .send()
            .await
            .map_err(|error| {
                trf!(
                    "No se pudo consultar OSV: {}",
                    "Could not ask OSV: {}",
                    error.without_url()
                )
            })?;
        if !response.status().is_success() {
            return Err(trf!(
                "OSV respondió {}.",
                "OSV answered {}.",
                response.status().as_u16()
            ));
        }
        let text = response.text().await.map_err(|error| error.to_string())?;
        let value: Value = serde_json::from_str(&text).map_err(|error| error.to_string())?;
        ids.extend(osv::batch_ids(&value, chunk.len())?);
    }

    // The details of each vulnerability, once, a few at a time.
    let mut unique: Vec<String> = Vec::new();
    for id in ids.iter().flatten() {
        if !unique.contains(id) {
            unique.push(id.clone());
        }
    }
    let without_details = unique.len().saturating_sub(osv::MAX_DETAILS);
    let mut details: HashMap<String, Value> = HashMap::new();
    for batch in unique
        .iter()
        .take(osv::MAX_DETAILS)
        .cloned()
        .collect::<Vec<_>>()
        .chunks(8)
    {
        let tasks: Vec<_> = batch
            .iter()
            .filter_map(|id| Some((id.clone(), osv::details_url(id)?)))
            .map(|(id, url)| {
                let client = client.clone();
                tauri::async_runtime::spawn(async move {
                    let response = client.get(url).send().await.ok()?;
                    if !response.status().is_success() {
                        return None;
                    }
                    let value: Value = serde_json::from_str(&response.text().await.ok()?).ok()?;
                    Some((id, value))
                })
            })
            .collect();
        for task in tasks {
            if let Ok(Some((id, value))) = task.await {
                details.insert(id, value);
            }
        }
    }

    let mut found: BTreeMap<String, Vec<Affected>> = BTreeMap::new();
    for ((package, owners), ids) in packages.iter().zip(&ids) {
        if ids.is_empty() {
            continue;
        }
        let vulns = osv::dedupe(
            ids.iter()
                .map(|id| match details.get(id) {
                    Some(detail) => osv::vuln_of(detail, package),
                    None => Vuln::bare(id),
                })
                .collect(),
        );
        for owner in owners {
            found.entry(owner.clone()).or_default().push(Affected {
                name: package.name.clone(),
                version: package.version.clone(),
                vulns: vulns.clone(),
            });
        }
    }
    Ok(VulnReport {
        checked: packages.len(),
        found,
        without_details,
    })
}

/// Placeholders are filled with this process's variables, as the agent
/// that starts the server would with its own.
fn env_var(name: &str) -> Option<String> {
    std::env::var(name).ok()
}

/// The last lines of what a server wrote about itself, masked.
fn tail(text: &str, max: usize) -> Option<String> {
    let text = text.trim();
    if text.is_empty() {
        return None;
    }
    let start = text
        .char_indices()
        .rev()
        .nth(max.saturating_sub(1))
        .map(|(at, _)| at)
        .unwrap_or(0);
    Some(probe::mask_text(text[start..].trim()))
}

mod stdio {
    //! A server started as a program: spoken to through its input and
    //! output, one JSON message per line.

    use std::io::{BufRead, BufReader, Read, Write};
    use std::process::{Child, ChildStdin, Command, Stdio};
    use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
    use std::sync::{Arc, Mutex};
    use std::thread;
    use std::time::{Duration, Instant};

    use super::*;

    enum Ended {
        /// It closed its output: it stopped.
        Closed,
        Timeout,
    }

    fn send(stdin: &mut ChildStdin, message: &str) -> Result<(), Ended> {
        writeln!(stdin, "{message}")
            .and_then(|_| stdin.flush())
            .map_err(|_| Ended::Closed)
    }

    fn wait(lines: &Receiver<String>, id: u64, deadline: Instant) -> Result<Reply, Ended> {
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return Err(Ended::Timeout);
            }
            match lines.recv_timeout(left) {
                Ok(line) => {
                    if let Some(reply) = probe::reply_to(&line, id) {
                        return Ok(reply);
                    }
                }
                Err(RecvTimeoutError::Timeout) => return Err(Ended::Timeout),
                Err(RecvTimeoutError::Disconnected) => return Err(Ended::Closed),
            }
        }
    }

    /// Stops the server and every program it started (`npx` starts node).
    fn stop(child: &mut Child) {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            let _ = Command::new("taskkill")
                .args(["/PID", &child.id().to_string(), "/T", "/F"])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .creation_flags(CREATE_NO_WINDOW)
                .status();
        }
        let _ = child.kill();
        let _ = child.wait();
    }

    pub fn probe(
        spec: &ProbeSpec,
        command: &str,
        args: &[String],
        env: &[(String, String)],
    ) -> Probe {
        let search = term_tools::fresh_path().or_else(|| std::env::var_os("PATH"));
        let program = expand(command, &spec.vars, &env_var);
        let Some(path) = find_program_in(&program, search.as_deref()) else {
            return Probe::failed(
                "not_started",
                Some(trf!(
                    "No se encontró {}.",
                    "{} was not found.",
                    term_extensions::risk::program_name(&program)
                )),
            );
        };
        let mut command = Command::new(&path);
        command
            .args(args.iter().map(|arg| expand(arg, &spec.vars, &env_var)))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if let Some(search) = &search {
            command.env("PATH", search);
        }
        for (key, value) in env {
            command.env(key, expand(value, &spec.vars, &env_var));
        }
        if let Some(cwd) = spec.cwd.as_ref().filter(|cwd| cwd.is_dir()) {
            command.current_dir(cwd);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }
        let mut child = match command.spawn() {
            Ok(child) => child,
            Err(error) => return Probe::failed("not_started", Some(error.to_string())),
        };
        let (Some(mut stdin), Some(stdout), Some(mut stderr)) =
            (child.stdin.take(), child.stdout.take(), child.stderr.take())
        else {
            stop(&mut child);
            return Probe::failed("not_started", None);
        };

        // Lines that are no message, such as a usage text, say why a
        // program that is no server stopped.
        let printed = Arc::new(Mutex::new(Vec::<String>::new()));
        let keeper = printed.clone();
        let (sender, lines) = mpsc::channel();
        thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                if !line.trim_start().starts_with('{') {
                    let mut kept = lock(&keeper);
                    kept.push(line.chars().take(300).collect());
                    if kept.len() > 6 {
                        kept.remove(0);
                    }
                }
                if sender.send(line).is_err() {
                    break;
                }
            }
        });
        let said = Arc::new(Mutex::new(String::new()));
        let writer = said.clone();
        thread::spawn(move || {
            let mut buffer = [0u8; 4096];
            while let Ok(read) = stderr.read(&mut buffer) {
                if read == 0 {
                    break;
                }
                let mut said = lock(&writer);
                said.push_str(&String::from_utf8_lossy(&buffer[..read]));
                if said.len() > 16_000 {
                    let cut = said.len() - 8_000;
                    let cut = (cut..said.len())
                        .find(|at| said.is_char_boundary(*at))
                        .unwrap_or(0);
                    said.drain(..cut);
                }
            }
        });

        let deadline = Instant::now() + Duration::from_secs(probe::TIMEOUT_SECS);
        let result = talk(&mut stdin, &lines, deadline);
        drop(stdin);
        stop(&mut child);
        // What it wrote while it stopped.
        thread::sleep(Duration::from_millis(100));
        let said = tail(&lock(&said), 500).or_else(|| tail(&lock(&printed).join("\n"), 500));
        match result {
            Ok(mut found) => {
                if !found.ok {
                    found.detail = found.detail.or(said);
                }
                found
            }
            Err(Ended::Closed) => Probe::failed("exited", said),
            Err(Ended::Timeout) => Probe::failed("no_answer", said),
        }
    }

    fn talk(
        stdin: &mut ChildStdin,
        lines: &Receiver<String>,
        deadline: Instant,
    ) -> Result<Probe, Ended> {
        send(stdin, &probe::initialize(1))?;
        let hello = match wait(lines, 1, deadline)? {
            Reply::Result(result) => result,
            Reply::Error(text) => return Ok(Probe::failed("refused", Some(text))),
        };
        send(stdin, &probe::initialized())?;
        let mut tools = Vec::new();
        let mut cursor: Option<String> = None;
        let mut note = None;
        for page in 0..probe::MAX_PAGES {
            let id = 2 + page as u64;
            send(stdin, &probe::list_tools(id, cursor.as_deref()))?;
            match wait(lines, id, deadline) {
                Ok(Reply::Result(result)) => {
                    let (names, next) = probe::tools_of(&result);
                    tools.extend(names);
                    match next {
                        Some(next) => cursor = Some(next),
                        None => break,
                    }
                }
                // A server may have no tools, only prompts or resources.
                Ok(Reply::Error(_)) => break,
                Err(Ended::Timeout) => {
                    note = Some(
                        tr!(
                            "No terminó de listar sus herramientas.",
                            "It did not finish listing its tools."
                        )
                        .to_owned(),
                    );
                    break;
                }
                Err(ended) => return Err(ended),
            }
        }
        Ok(Probe {
            ok: true,
            code: "answers",
            server: probe::server_of(&hello),
            tools,
            detail: note,
        })
    }
}

mod http {
    //! A server reached at an address: each message is a `POST`, answered
    //! with JSON or with a stream of events. Older servers (`sse`) stream
    //! events at a `GET` instead.

    use reqwest::header::{ACCEPT, CONTENT_TYPE};
    use reqwest::{Client, Response, StatusCode};

    use super::*;

    pub fn client(timeout: Duration) -> Result<Client, String> {
        // The provider the updater installs when it needs one, so both work
        // whichever goes first. ring has no post-quantum key exchange (hence
        // the deprecation); the other provider would bring a large crate.
        if rustls::crypto::CryptoProvider::get_default().is_none() {
            #[allow(deprecated)]
            let _ = rustls::crypto::ring::default_provider().install_default();
        }
        Client::builder()
            .timeout(timeout)
            .connect_timeout(Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::limited(3))
            .user_agent(concat!("Terminal_Duck/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|error| error.to_string())
    }

    struct Session<'a> {
        client: Client,
        url: &'a str,
        headers: Vec<(String, String)>,
        id: Option<String>,
        version: Option<String>,
    }

    impl Session<'_> {
        async fn post(&self, body: String) -> Result<Response, reqwest::Error> {
            let mut request = self
                .client
                .post(self.url)
                .header(CONTENT_TYPE, "application/json")
                .header(ACCEPT, "application/json, text/event-stream")
                .body(body);
            for (key, value) in &self.headers {
                request = request.header(key.as_str(), value.as_str());
            }
            if let Some(id) = &self.id {
                request = request.header("Mcp-Session-Id", id.as_str());
            }
            if let Some(version) = &self.version {
                request = request.header("MCP-Protocol-Version", version.as_str());
            }
            request.send().await
        }
    }

    /// The answer to request `id` in a response: JSON, or a message of its
    /// stream of events. A stream may stay open: it is read only until the
    /// answer comes.
    async fn reply_in(mut response: Response, id: u64) -> Option<Reply> {
        let streams = response
            .headers()
            .get(CONTENT_TYPE)
            .and_then(|kind| kind.to_str().ok())
            .is_some_and(|kind| kind.starts_with("text/event-stream"));
        let mut body: Vec<u8> = Vec::new();
        while let Ok(Some(chunk)) = response.chunk().await {
            body.extend_from_slice(&chunk);
            if streams {
                let text = String::from_utf8_lossy(&body);
                if let Some(reply) = probe::sse_messages(&text)
                    .iter()
                    .find_map(|message| probe::reply_to(message, id))
                {
                    return Some(reply);
                }
            }
            if body.len() > 4 * 1024 * 1024 {
                break;
            }
        }
        let text = String::from_utf8_lossy(&body);
        if streams {
            probe::sse_messages(&text)
                .iter()
                .find_map(|message| probe::reply_to(message, id))
        } else {
            probe::reply_to(&text, id)
        }
    }

    fn unreachable(error: reqwest::Error) -> Probe {
        let error = error.without_url();
        let text = if error.is_timeout() {
            tr!("No respondió a tiempo.", "It did not answer in time.").to_owned()
        } else if error.is_connect() {
            tr!("No se pudo conectar.", "Could not connect.").to_owned()
        } else {
            error.to_string()
        };
        Probe::failed("unreachable", Some(text))
    }

    fn status_failure(status: StatusCode) -> Probe {
        if matches!(status, StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN) {
            Probe::failed("needs_login", None)
        } else {
            Probe::failed("http_error", Some(format!("HTTP {}", status.as_u16())))
        }
    }

    /// An older server streams events at a `GET`; its first event says
    /// where to send messages. That it streams is checked, not its tools.
    async fn streams(client: &Client, url: &str, headers: &[(String, String)]) -> Probe {
        let mut request = client.get(url).header(ACCEPT, "text/event-stream");
        for (key, value) in headers {
            request = request.header(key.as_str(), value.as_str());
        }
        let mut response = match request.send().await {
            Ok(response) => response,
            Err(error) => return unreachable(error),
        };
        if !response.status().is_success() {
            return status_failure(response.status());
        }
        match response.chunk().await {
            Ok(Some(chunk)) if String::from_utf8_lossy(&chunk).contains("endpoint") => Probe {
                ok: true,
                code: "streams",
                server: None,
                tools: Vec::new(),
                detail: None,
            },
            _ => Probe::failed(
                "no_answer",
                Some(
                    tr!(
                        "No envió la dirección para hablarle.",
                        "It did not send the address to talk to it."
                    )
                    .to_owned(),
                ),
            ),
        }
    }

    pub async fn probe(
        spec: &ProbeSpec,
        url: &str,
        headers: &[(String, String)],
        sse: bool,
    ) -> Probe {
        let client = match client(Duration::from_secs(probe::TIMEOUT_SECS / 2)) {
            Ok(client) => client,
            Err(error) => return Probe::failed("unreachable", Some(error)),
        };
        let url = expand(url, &spec.vars, &env_var);
        let headers: Vec<(String, String)> = headers
            .iter()
            .map(|(key, value)| (key.clone(), expand(value, &spec.vars, &env_var)))
            .collect();
        let mut session = Session {
            client: client.clone(),
            url: &url,
            headers,
            id: None,
            version: None,
        };

        let response = match session.post(probe::initialize(1)).await {
            Ok(response) => response,
            Err(_) if sse => return streams(&client, &url, &session.headers).await,
            Err(error) => return unreachable(error),
        };
        let status = response.status();
        if !status.is_success() {
            if sse
                && matches!(
                    status,
                    StatusCode::NOT_FOUND | StatusCode::METHOD_NOT_ALLOWED
                )
            {
                return streams(&client, &url, &session.headers).await;
            }
            return status_failure(status);
        }
        session.id = response
            .headers()
            .get("mcp-session-id")
            .and_then(|id| id.to_str().ok())
            .map(str::to_owned);
        let hello = match reply_in(response, 1).await {
            Some(Reply::Result(result)) => result,
            Some(Reply::Error(text)) => return Probe::failed("refused", Some(text)),
            None => {
                return Probe::failed(
                    "no_answer",
                    Some(
                        tr!(
                            "No respondió como servidor MCP.",
                            "It did not answer as an MCP server."
                        )
                        .to_owned(),
                    ),
                )
            }
        };
        session.version = hello
            .get("protocolVersion")
            .and_then(Value::as_str)
            .map(str::to_owned);
        let _ = session.post(probe::initialized()).await;

        let mut tools = Vec::new();
        let mut cursor: Option<String> = None;
        for page in 0..probe::MAX_PAGES {
            let id = 2 + page as u64;
            let Ok(response) = session.post(probe::list_tools(id, cursor.as_deref())).await else {
                break;
            };
            if !response.status().is_success() {
                break;
            }
            match reply_in(response, id).await {
                Some(Reply::Result(result)) => {
                    let (names, next) = probe::tools_of(&result);
                    tools.extend(names);
                    match next {
                        Some(next) => cursor = Some(next),
                        None => break,
                    }
                }
                _ => break,
            }
        }
        // The session is closed, as a client that is done should.
        if let Some(id) = &session.id {
            let mut request = client
                .delete(url.as_str())
                .header("Mcp-Session-Id", id.as_str());
            for (key, value) in &session.headers {
                request = request.header(key.as_str(), value.as_str());
            }
            let _ = request.send().await;
        }
        Probe {
            ok: true,
            code: "answers",
            server: probe::server_of(&hello),
            tools,
            detail: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use term_extensions::scan::Private;
    use term_extensions::{Ecosystem, Library};

    fn package(name: &str) -> Package {
        Package {
            ecosystem: Ecosystem::Npm,
            name: name.to_owned(),
            version: "1.0.0".to_owned(),
        }
    }

    #[test]
    fn each_package_is_asked_about_once_with_everything_it_belongs_to() {
        let mut scan = Scan::default();
        for id in ["l1", "l2"] {
            scan.report.libraries.push(Library {
                id: id.to_owned(),
                file: "package.json".to_owned(),
                ecosystem: Ecosystem::Npm,
                direct: Vec::new(),
                total: 1,
                warnings: Vec::new(),
                packages: vec![package("react"), package(id)],
            });
        }
        scan.private.insert(
            "i3".to_owned(),
            Private {
                packages: vec![package("react")],
                ..Private::default()
            },
        );
        let found = packages_of(&scan);
        assert_eq!(found.len(), 3);
        assert_eq!(
            found[0],
            (
                package("react"),
                vec!["l1".to_owned(), "l2".to_owned(), "i3".to_owned()]
            )
        );
    }

    #[test]
    fn only_the_end_of_what_a_server_wrote_is_kept() {
        assert_eq!(tail("  \n", 10), None);
        assert_eq!(tail("first\nlast", 4).as_deref(), Some("last"));
        assert_eq!(tail("ñandú", 10).as_deref(), Some("ñandú"));
    }
}
