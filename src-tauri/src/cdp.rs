//! Commands of the DevTools protocol, sent to a tab of the browser.
//!
//! This is how an agent's actions reach a page as if a person did them: a
//! click from `Input.dispatchMouseEvent` is a real click for the page. The
//! commands go through the web view itself, with no port open to anyone.

use std::sync::mpsc;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::Webview;
use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
use windows::core::{HSTRING, PCWSTR};

/// How long a page may take to answer one command.
const TIMEOUT: Duration = Duration::from_secs(15);

/// Sends `method` with `params` to the page of `webview` and waits for its
/// answer. Never call it from the main thread: the answer arrives there.
pub fn call(webview: &Webview, method: &str, params: &Value) -> Result<Value, String> {
    let (sender, answer) = mpsc::channel::<Result<String, String>>();
    let method = method.to_owned();
    let params = params.to_string();
    webview
        .with_webview(move |platform| {
            let failed = sender.clone();
            let sent = (|| -> windows::core::Result<()> {
                // SAFETY: the controller belongs to this web view and is used
                // on the main thread, where this closure runs.
                let core = unsafe { platform.controller().CoreWebView2()? };
                let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                    move |error, json| {
                        let _ = sender.send(match error {
                            Ok(()) => Ok(json),
                            Err(error) if json.is_empty() => Err(error.message()),
                            Err(_) => Err(json),
                        });
                        Ok(())
                    },
                ));
                let method = HSTRING::from(method);
                let params = HSTRING::from(params);
                // SAFETY: both strings outlive the call, which copies them.
                unsafe {
                    core.CallDevToolsProtocolMethod(
                        PCWSTR(method.as_ptr()),
                        PCWSTR(params.as_ptr()),
                        &handler,
                    )
                }
            })();
            if let Err(error) = sent {
                let _ = failed.send(Err(error.message()));
            }
        })
        .map_err(|error| error.to_string())?;
    let json = answer
        .recv_timeout(TIMEOUT)
        .map_err(|_| "the page did not answer in time".to_owned())??;
    serde_json::from_str(&json).map_err(|error| error.to_string())
}

/// Runs `script`, an expression that gives a JSON string, in the page and
/// reads that JSON back.
pub fn evaluate(webview: &Webview, script: &str) -> Result<Value, String> {
    let result = call(
        webview,
        "Runtime.evaluate",
        &json!({ "expression": script, "returnByValue": true }),
    )?;
    if let Some(problem) = result.get("exceptionDetails") {
        let text = problem
            .pointer("/exception/description")
            .or_else(|| problem.get("text"))
            .and_then(Value::as_str)
            .unwrap_or("the script failed");
        return Err(text.to_owned());
    }
    let text = result
        .pointer("/result/value")
        .and_then(Value::as_str)
        .ok_or_else(|| "the page gave nothing back".to_owned())?;
    serde_json::from_str(text).map_err(|error| error.to_string())
}
