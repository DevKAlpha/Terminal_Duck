//! A conversation with DuckBord: one JSON message per line, over a named pipe
//! (the desktop app) or a local socket (the web hub).
//!
//! `apps/desktop/src/agentDoor.ts` in DuckBord describes the messages.

use std::io::{self, BufRead, BufReader, Read, Write};
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};

use crate::handshake::{self, Key, Side};

/// The version of the messages both sides must speak.
pub const PROTOCOL: u64 = 1;
/// The longest line: a whole board travels in one.
pub const LINE_MAX: u64 = 96 * 1024 * 1024;
const HELLO_MAX: u64 = 4 * 1024;
const HANDSHAKE: Duration = Duration::from_secs(5);

/// What DuckBord answers.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Answer {
    pub ok: bool,
    /// For the agent.
    pub text: String,
    /// For this program only.
    pub data: Value,
}

impl Answer {
    pub fn failed(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            ..Self::default()
        }
    }
}

/// Why a call has no answer.
#[derive(Debug, PartialEq, Eq)]
pub enum Lost {
    /// It never left: it can be sent again.
    NotSent,
    /// It left, and the other side closed: maybe it was done, maybe not.
    Unknown,
    /// No answer in time.
    Late,
}

/// Who asks for something.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// A tool the agent chose.
    Tool,
    /// A step this program takes around a backup. Never from an agent's words.
    Step,
    /// A request of DuckBord's own page, drawn by Terminal_Duck in its window.
    /// Nothing an agent or the `duckbord` program asks for is one.
    Page,
    /// About the other side itself.
    Own,
}

/// One conversation, already proved on both sides. A thread owns the stream,
/// because a named pipe cannot be read with a time limit.
#[derive(Debug)]
pub struct Conversation {
    ask: Sender<String>,
    answers: Receiver<Result<String, Lost>>,
    next: u64,
    /// SHA-256 of the catalog the other side has.
    pub catalog: String,
}

/// One line without its end; an error when the other side closed or the line
/// is longer than `max`.
pub fn read_line(from: &mut impl BufRead, max: u64) -> io::Result<String> {
    let mut line = Vec::new();
    from.by_ref().take(max).read_until(b'\n', &mut line)?;
    if line.pop() != Some(b'\n') {
        return Err(io::ErrorKind::UnexpectedEof.into());
    }
    String::from_utf8(line).map_err(|_| io::ErrorKind::InvalidData.into())
}

pub fn write_line(to: &mut impl Write, message: &Value) -> io::Result<()> {
    let mut line = message.to_string();
    line.push('\n');
    to.write_all(line.as_bytes())?;
    to.flush()
}

fn text_of<'a>(message: &'a Value, name: &str) -> io::Result<&'a str> {
    message[name]
        .as_str()
        .ok_or_else(|| io::ErrorKind::InvalidData.into())
}

/// Proves to the side that was waiting that this program has `key`, and checks
/// that it has it too. Returns the hash of its catalog.
fn enter<S: Read + Write>(stream: &mut BufReader<S>, key: &Key, agent: &str) -> io::Result<String> {
    let refused = || io::Error::from(io::ErrorKind::PermissionDenied);
    let hello: Value = serde_json::from_str(&read_line(stream, HELLO_MAX)?)?;
    if hello["duckbord"].as_u64() != Some(PROTOCOL) {
        return Err(io::ErrorKind::Unsupported.into());
    }
    let theirs = text_of(&hello, "nonce")?;
    handshake::unhex(theirs).ok_or_else(refused)?;
    let mine = handshake::hex(&handshake::random());
    let proof = handshake::hex(&handshake::sign(key, Side::Client, theirs, &mine));
    write_line(
        stream.get_mut(),
        &json!({ "nonce": mine, "proof": proof, "agent": agent }),
    )?;
    let welcome: Value = serde_json::from_str(&read_line(stream, HELLO_MAX)?)?;
    if !handshake::proves(
        key,
        Side::Server,
        theirs,
        &mine,
        text_of(&welcome, "proof")?,
    ) {
        return Err(refused());
    }
    Ok(text_of(&welcome, "catalog")?.to_owned())
}

/// The other end of `enter`: lets in only who has `key`.
pub fn receive<S: Read + Write>(
    stream: &mut BufReader<S>,
    key: &Key,
    catalog: &str,
) -> io::Result<String> {
    let mine = handshake::hex(&handshake::random());
    write_line(
        stream.get_mut(),
        &json!({ "duckbord": PROTOCOL, "nonce": mine }),
    )?;
    let hello: Value = serde_json::from_str(&read_line(stream, HELLO_MAX)?)?;
    let theirs = text_of(&hello, "nonce")?;
    if handshake::unhex(theirs).is_none()
        || !handshake::proves(key, Side::Client, &mine, theirs, text_of(&hello, "proof")?)
    {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    let proof = handshake::hex(&handshake::sign(key, Side::Server, &mine, theirs));
    write_line(
        stream.get_mut(),
        &json!({ "proof": proof, "catalog": catalog }),
    )?;
    Ok(hello["agent"].as_str().unwrap_or_default().to_owned())
}

impl Conversation {
    /// Starts talking over `stream`, which is already connected.
    pub fn start<S>(stream: S, key: Key, agent: &str) -> io::Result<Self>
    where
        S: Read + Write + Send + 'static,
    {
        let (ask, asked) = mpsc::channel::<String>();
        let (answer, answers) = mpsc::channel();
        let (entered, welcome) = mpsc::channel();
        let agent = agent.to_owned();
        thread::spawn(move || {
            let mut stream = BufReader::new(stream);
            let result = enter(&mut stream, &key, &agent);
            let failed = result.is_err();
            if entered.send(result).is_err() || failed {
                return;
            }
            for line in asked {
                let sent = stream.get_mut().write_all(line.as_bytes());
                let result = match sent {
                    Err(_) => Err(Lost::NotSent),
                    Ok(()) => read_line(&mut stream, LINE_MAX).map_err(|_| Lost::Unknown),
                };
                let over = result.is_err();
                if answer.send(result).is_err() || over {
                    return;
                }
            }
        });
        let catalog = welcome
            .recv_timeout(HANDSHAKE)
            .map_err(|_| io::Error::from(io::ErrorKind::TimedOut))??;
        Ok(Self {
            ask,
            answers,
            next: 0,
            catalog,
        })
    }

    /// Asks one thing and waits for its answer. After an error the
    /// conversation is over.
    pub fn call(
        &mut self,
        kind: Kind,
        name: &str,
        args: &Value,
        wait: Duration,
    ) -> Result<Answer, Lost> {
        self.next += 1;
        let kind = match kind {
            Kind::Tool => "tool",
            Kind::Step => "step",
            Kind::Page => "page",
            Kind::Own => name,
        };
        let message = json!({ "id": self.next, "kind": kind, "name": name, "args": args });
        self.ask
            .send(format!("{message}\n"))
            .map_err(|_| Lost::NotSent)?;
        let line = self.answers.recv_timeout(wait).map_err(|_| Lost::Late)??;
        let answer: Value = serde_json::from_str(&line).map_err(|_| Lost::Unknown)?;
        if answer["id"].as_u64() != Some(self.next) {
            return Err(Lost::Unknown);
        }
        serde_json::from_value(answer).map_err(|_| Lost::Unknown)
    }
}
