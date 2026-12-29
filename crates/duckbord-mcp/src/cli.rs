//! `duckbord` in a terminal, for people and for scripts. Everything goes
//! through the same tools as the agents.

use std::io::{self, IsTerminal, Write};
use std::process::ExitCode;

use serde_json::{json, Map, Value};

use crate::config::Web as WebConfig;
use crate::lang::{english, tr};
use crate::server::Server;
use crate::{hub, project, protocol, web};

/// How the terminal signs its changes.
const NAME: &str = "Terminal";

/// What `duckbord help` says, in the language in use.
fn help() -> &'static str {
    tr(HELP, HELP_EN).trim_end()
}

const HELP: &str = "\
duckbord: tus tableros de DuckBord desde la terminal y para agentes de IA

  duckbord boards                       Lista los tableros
  duckbord board [tablero]              Muestra un tablero
  duckbord card <tablero> <#n>          Muestra una tarjeta
  duckbord find <texto>                 Busca tarjetas en todos los tableros
  duckbord add <tablero> <columna> <título>
                                        Crea una tarjeta
  duckbord move <tablero> <#n> <columna>
                                        Mueve una tarjeta
  duckbord comment <tablero> <#n> <texto>
                                        Comenta una tarjeta
  duckbord undo <tablero>               Deshace el último cambio hecho desde aquí
  duckbord backup <tablero>             Guarda una copia completa
  duckbord backups                      Lista las copias
  duckbord restore <copia>              Recupera una; nunca reemplaza un tablero
  duckbord open [tablero]               Trae DuckBord al frente
  duckbord call <herramienta> [json]    Usa cualquier herramienta de los agentes

  duckbord mcp                          Servidor MCP (lo inicia el agente)
  duckbord mcp config                   Cómo añadirlo a cada agente

  duckbord web pair                     Permite usar los tableros del navegador
  duckbord web status                   Dice si está permitido
  duckbord web off                      Deja de permitirlo

  --web                                 Usa el navegador en vez de la app

  Para llevar un tablero de la app al navegador: «duckbord backup Red» y
  «duckbord restore <copia> --web». Al revés, igual.

  <tablero> es su nombre o su id. Un punto es el tablero enlazado al proyecto
  de esta carpeta, el mismo que se usa si no escribes ninguno.

  Habla español o inglés: el de DUCKBORD_LANG (es o en) o el del sistema.
";

const HELP_EN: &str = "\
duckbord: your DuckBord boards from the terminal and for AI agents

  duckbord boards                       Lists the boards
  duckbord board [board]                Shows a board
  duckbord card <board> <#n>            Shows a card
  duckbord find <text>                  Finds cards in every board
  duckbord add <board> <column> <title>
                                        Creates a card
  duckbord move <board> <#n> <column>
                                        Moves a card
  duckbord comment <board> <#n> <text>
                                        Comments on a card
  duckbord undo <board>                 Undoes the last change made from here
  duckbord backup <board>               Keeps a full copy
  duckbord backups                      Lists the copies
  duckbord restore <copy>               Brings one back; it never replaces a board
  duckbord open [board]                 Brings DuckBord to the front
  duckbord call <tool> [json]           Uses any tool of the agents

  duckbord mcp                          MCP server (the agent starts it)
  duckbord mcp config                   How to add it to each agent

  duckbord web pair                     Lets it use the boards of the browser
  duckbord web status                   Says whether it may
  duckbord web off                      Stops letting it

  --web                                 Uses the browser instead of the app

  To take a board from the app to the browser: «duckbord backup Red» and
  «duckbord restore <copy> --web». The other way round, the same.

  <board> is its name or its id. A dot is the board linked to the project of
  this folder, the same one used when you write none.

  It speaks Spanish or English: the one of DUCKBORD_LANG (es or en) or the
  system's.
";

/// Runs the command in `args` (without the name of the program).
pub fn run(args: Vec<String>) -> ExitCode {
    let mut args = args;
    let on_web = args
        .iter()
        .position(|arg| arg == "--web")
        .map(|at| args.remove(at));
    let words: Vec<&str> = args.iter().map(String::as_str).collect();
    let tool = |name: &str, args: Value| tool(name, args, on_web.is_some());
    let change = |board: &str, change: Value| {
        tool("cards_edit", json!({ "board": board, "changes": [change] }))
    };
    match words[..] {
        ["mcp"] => {
            protocol::serve(io::stdin().lock(), io::stdout(), Server::default());
            ExitCode::SUCCESS
        }
        ["mcp", "config"] => say(&mcp_config()),
        ["hub"] => match hub::run() {
            Ok(()) => ExitCode::SUCCESS,
            Err(error) => fail(&error.to_string()),
        },
        ["web", "pair"] => {
            println!(
                "{}",
                tr(
                    "Acepta en la página de DuckBord que se abre en tu navegador…",
                    "Accept on the page of DuckBord that opens in your browser…"
                )
            );
            match web::pair() {
                Ok(()) => say(tr(
                    "Listo: los agentes ya pueden usar los tableros de ese navegador.",
                    "Done: agents can now use the boards of that browser.",
                )),
                Err(error) => fail(&error),
            }
        }
        ["web", "off"] => {
            let mut config = WebConfig::load();
            config.turn_off();
            match config.save() {
                Ok(()) => say(tr(
                    "Los agentes ya no pueden usar los tableros del navegador.",
                    "Agents can no longer use the boards of the browser.",
                )),
                Err(error) if english() => fail(&format!("Could not save it: {error}")),
                Err(error) => fail(&format!("No se pudo guardar: {error}")),
            }
        }
        ["web", "status"] => say(if WebConfig::load().is_paired() {
            tr(
                "Permitido: los agentes pueden usar los tableros del navegador.",
                "Allowed: agents can use the boards of the browser.",
            )
        } else {
            tr(
                "No permitido. Actívalo con «duckbord web pair».",
                "Not allowed. Turn it on with «duckbord web pair».",
            )
        }),
        ["boards"] => tool("boards_list", json!({})),
        ["board"] => tool("board_read", json!({})),
        ["backups"] => tool("backups_list", json!({})),
        ["restore", backup] => tool("board_restore", json!({ "backup": backup })),
        ["open"] => tool("app_open", json!({})),
        ["open", board] => tool("app_open", json!({ "board": board })),
        ["board", board] => tool("board_read", json!({ "board": board })),
        ["card", board, card] => tool("card_read", json!({ "board": board, "card": card })),
        ["find", ref text @ ..] if !text.is_empty() => {
            tool("cards_find", json!({ "text": text.join(" ") }))
        }
        ["add", board, column, ref title @ ..] if !title.is_empty() => change(
            board,
            json!({ "do": "create", "to": column, "title": title.join(" ") }),
        ),
        ["move", board, card, column] => {
            change(board, json!({ "do": "move", "card": card, "to": column }))
        }
        ["comment", board, card, ref text @ ..] if !text.is_empty() => change(
            board,
            json!({ "do": "comment", "card": card, "text": text.join(" ") }),
        ),
        ["undo", board] => tool("board_undo", json!({ "board": board })),
        ["backup", board] => tool("board_backup", json!({ "board": board })),
        ["call", name] => tool(name, json!({})),
        ["call", name, args] => match serde_json::from_str::<Map<String, Value>>(args) {
            Ok(args) => tool(name, Value::Object(args)),
            Err(error) if english() => fail(&format!("The JSON is not valid: {error}")),
            Err(error) => fail(&format!("El JSON no es válido: {error}")),
        },
        ["--version" | "-V"] => say(&format!("duckbord {}", env!("CARGO_PKG_VERSION"))),
        [] | ["help" | "--help" | "-h"] => say(help()),
        _ => fail(&format!(
            "{}\n\n{}",
            tr("No conozco esa orden.", "I do not know that command."),
            help()
        )),
    }
}

fn say(text: &str) -> ExitCode {
    // Whoever reads may stop halfway (`| head`): that is not an error.
    let _ = writeln!(io::stdout(), "{text}");
    ExitCode::SUCCESS
}

fn fail(text: &str) -> ExitCode {
    let _ = writeln!(io::stderr(), "{text}");
    ExitCode::FAILURE
}

fn tool(name: &str, args: Value, on_web: bool) -> ExitCode {
    let Value::Object(mut args) = args else {
        return fail(tr(
            "Los argumentos son un objeto JSON.",
            "The arguments are an object of JSON.",
        ));
    };
    if args.get("board") == Some(&json!(".")) {
        if project::link().is_none() {
            return fail(tr(
                "Esta carpeta no está en un proyecto enlazado a un tablero.",
                "This folder is not in a project linked to a board.",
            ));
        }
        args.remove("board");
    }
    let server = Server::default();
    if on_web
        && server
            .catalog()
            .tool(name)
            .is_some_and(|tool| tool.takes("place"))
    {
        args.insert("place".into(), json!("web"));
    }
    match server.run(NAME, name, args) {
        None => fail(tr(
            "No hay ninguna herramienta con ese nombre.",
            "There is no tool with that name.",
        )),
        Some((reply, _)) if reply.failed => fail(&reply.text),
        Some((reply, _)) => {
            // The marks are for agents; a person does not need them.
            let people = io::stdout().is_terminal();
            let text = reply.text;
            say(&if people { without_marks(&text) } else { text })
        }
    }
}

fn without_marks(text: &str) -> String {
    text.lines()
        .filter(|line| !matches!(line.trim(), "<board-content>" | "</board-content>"))
        .collect::<Vec<_>>()
        .join("\n")
}

/// How to add this program to the agents that Terminal_Duck does not set up.
fn mcp_config() -> String {
    let path = std::env::current_exe()
        .map(|path| path.display().to_string())
        .unwrap_or_else(|_| "duckbord".into());
    let quoted = json!(path);
    format!(
        "Claude Code:\n  claude mcp add --scope user duckbord -- \"{path}\" mcp\n\n\
         Codex:\n  codex mcp add duckbord -- \"{path}\" mcp\n\n\
         Gemini (~/.gemini/settings.json), Copilot (~/.copilot/mcp-config.json), Cursor (~/.cursor/mcp.json):\n  \
         {{ \"mcpServers\": {{ \"duckbord\": {{ \"command\": {quoted}, \"args\": [\"mcp\"] }} }} }}\n\n\
         OpenCode (~/.config/opencode/opencode.json):\n  \
         {{ \"mcp\": {{ \"duckbord\": {{ \"type\": \"local\", \"command\": [{quoted}, \"mcp\"] }} }} }}"
    )
}
