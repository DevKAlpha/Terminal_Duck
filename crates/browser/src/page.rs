//! What runs inside a page of the browser, and the keys an agent can press.
//!
//! The scripts are functions in text; `call` gives them their argument as
//! JSON, so nothing an agent or a page sends can change the script. Each
//! returns a JSON string, which the app reads back.
//!
//! What the scripts keep between calls (the elements of the last snapshot,
//! the pointer) hangs from a symbol of the page's window, out of the way of
//! the page's own names.

use serde_json::Value;

/// `function` called with `argument`, as one expression.
pub fn call(function: &str, argument: &Value) -> String {
    format!("({function})({argument})")
}

/// Reads the page: title, address, visible text, and every element that can
/// be clicked or typed into, numbered `e1`, `e2`… Those refs are what the
/// agent hands back to click or type. Argument: the most characters of text.
pub const SNAPSHOT: &str = r##"function (maxText) {
  const key = Symbol.for('terminal-duck');
  const own = window[key] || (window[key] = {});
  own.refs = new Map();
  const selector = 'a[href], button, input:not([type=hidden]), textarea, select, summary, [contenteditable=""], [contenteditable=true], [role=button], [role=link], [role=checkbox], [role=radio], [role=tab], [role=menuitem], [role=option], [role=switch], [role=combobox], [role=textbox], [role=searchbox]';
  const clean = (text) => (text || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  };
  const nameOf = (el) => {
    const labelled = el.getAttribute('aria-labelledby');
    const byId = labelled && labelled.split(/\s+/).map((id) => document.getElementById(id)?.innerText || '').join(' ');
    const label = el.labels && el.labels[0] ? el.labels[0].innerText : '';
    return clean(el.getAttribute('aria-label') || byId || label || el.getAttribute('placeholder') ||
      el.getAttribute('alt') || el.getAttribute('title') ||
      (el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(el.type) ? el.value : '') ||
      el.innerText || el.getAttribute('name') || '');
  };
  const kindOf = (el) => {
    const role = el.getAttribute('role');
    if (role) return role;
    const tag = el.tagName.toLowerCase();
    if (tag === 'a') return 'link';
    if (tag === 'input') {
      const type = (el.type || 'text').toLowerCase();
      if (['submit', 'button', 'reset', 'image'].includes(type)) return 'button';
      if (type === 'checkbox' || type === 'radio') return type;
      return type === 'text' ? 'text field' : type + ' field';
    }
    if (tag === 'textarea') return 'text area';
    if (el.isContentEditable) return 'text area';
    return tag;
  };
  const lines = [];
  let count = 0;
  for (const el of document.querySelectorAll(selector)) {
    if (count >= 300) break;
    if (!visible(el)) continue;
    count += 1;
    const ref = 'e' + count;
    own.refs.set(ref, el);
    let line = '[' + ref + '] ' + kindOf(el) + ' "' + nameOf(el) + '"';
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      if (el.type === 'checkbox' || el.type === 'radio') line += el.checked ? ' (checked)' : ' (not checked)';
      else if (el.type === 'password') line += el.value ? ' (filled)' : ' (empty)';
      else line += el.value ? ' value="' + clean(el.value) + '"' : ' (empty)';
    }
    if (el.tagName === 'SELECT') line += ' selected="' + clean(el.selectedOptions[0]?.innerText) + '"';
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') line += ' (disabled)';
    if (el.tagName === 'A') {
      const href = el.getAttribute('href') || '';
      if (href && !href.startsWith('javascript:')) line += ' -> ' + href.slice(0, 120);
    }
    lines.push(line);
  }
  const text = (document.body ? document.body.innerText : '').replace(/\n{3,}/g, '\n\n').trim();
  return JSON.stringify({
    title: document.title,
    url: location.href,
    elements: lines,
    more: document.querySelectorAll(selector).length > count,
    text: text.length > maxText ? text.slice(0, maxText) + '\n[...]' : text,
    ready: document.readyState,
  });
}"##;

/// Finds the element `ref` of the last snapshot, brings it into view and
/// says where its middle is on screen, in CSS pixels. With `select`, it also
/// gets the keyboard and its text is selected, so typing replaces it.
/// Argument: `{ ref, select }`.
pub const TARGET: &str = r##"function (arg) {
  const own = window[Symbol.for('terminal-duck')];
  const el = own && own.refs && own.refs.get(arg.ref);
  if (!el || !el.isConnected) return JSON.stringify({ found: false });
  el.scrollIntoView({ block: 'center', inline: 'center' });
  if (arg.select) {
    el.focus();
    if (typeof el.select === 'function') el.select();
    else if (el.isContentEditable) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
  const box = el.getBoundingClientRect();
  return JSON.stringify({
    found: true,
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    name: (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 60),
  });
}"##;

/// The agent's pointer: an arrow in its colour with its name beside it,
/// above everything in the page and never in the way of a click. It glides
/// from where it was to `x`, `y`; with `click`, a ring shows the click.
/// Argument: `{ x, y, fromX, fromY, name, colour, click }`.
pub const POINTER: &str = r##"function (arg) {
  const key = Symbol.for('terminal-duck');
  const own = window[key] || (window[key] = {});
  if (!own.pointer || !own.pointer.host.isConnected) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = '<style>' +
      '.p{position:fixed;left:0;top:0;transition:transform .35s cubic-bezier(.2,.8,.2,1);will-change:transform}' +
      '.n{position:absolute;left:18px;top:18px;padding:2px 8px;border-radius:999px;font:600 12px system-ui,sans-serif;color:#fff;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.35)}' +
      '.r{position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;border:3px solid;opacity:0;transform:scale(.3)}' +
      '.r.on{animation:r .45s ease-out}' +
      '@keyframes r{0%{opacity:.9;transform:scale(.3)}100%{opacity:0;transform:scale(1.4)}}' +
      '</style><div class="p"><div class="r"></div>' +
      '<svg width="22" height="26" viewBox="0 0 22 26" style="position:absolute;left:-2px;top:-2px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))">' +
      '<path d="M2 2 L2 21 L7 16.5 L10.5 24 L14 22.5 L10.6 15.2 L17.5 15.2 Z" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>' +
      '<div class="n"></div></div>';
    (document.body || document.documentElement).appendChild(host);
    own.pointer = { host, root };
  }
  const { root } = own.pointer;
  const pointer = root.querySelector('.p');
  const name = root.querySelector('.n');
  const ring = root.querySelector('.r');
  root.querySelector('path').setAttribute('fill', arg.colour);
  name.textContent = arg.name;
  name.style.background = arg.colour;
  ring.style.borderColor = arg.colour;
  if (!own.pointer.placed) {
    pointer.style.transition = 'none';
    pointer.style.transform = 'translate(' + arg.fromX + 'px,' + arg.fromY + 'px)';
    pointer.getBoundingClientRect();
    pointer.style.transition = '';
    own.pointer.placed = true;
  }
  pointer.style.transform = 'translate(' + arg.x + 'px,' + arg.y + 'px)';
  if (arg.click) {
    setTimeout(() => {
      ring.classList.remove('on');
      ring.getBoundingClientRect();
      ring.classList.add('on');
    }, 360);
  }
  return JSON.stringify({ ok: true });
}"##;

/// How far the page has loaded, and its address and title.
pub const STATE: &str = r##"function () {
  return JSON.stringify({ ready: document.readyState, url: location.href, title: document.title });
}"##;

/// Scrolls by `pages` screens, down or up. Argument: `{ down, pages }`.
pub const SCROLL: &str = r##"function (arg) {
  const before = scrollY;
  scrollBy({ top: (arg.down ? 1 : -1) * innerHeight * 0.85 * arg.pages, behavior: 'instant' });
  return JSON.stringify({ moved: scrollY !== before, top: scrollY, bottom: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 });
}"##;

/// What `SNAPSHOT` found, as the agent reads it.
pub fn describe(snapshot: &Value) -> String {
    let field = |key: &str| {
        snapshot
            .get(key)
            .and_then(Value::as_str)
            .unwrap_or_default()
    };
    let mut out = format!("Page: {}\nAddress: {}\n", field("title"), field("url"));
    if field("ready") == "loading" {
        out.push_str("(The page is still loading.)\n");
    }
    let elements: Vec<&str> = snapshot
        .get("elements")
        .and_then(Value::as_array)
        .map(|list| list.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default();
    if elements.is_empty() {
        out.push_str("\nNothing to click or type into is visible.\n");
    } else {
        out.push_str("\nWhat you can click or type into (use the ref):\n");
        for line in elements {
            out.push_str(line);
            out.push('\n');
        }
        if snapshot.get("more").and_then(Value::as_bool) == Some(true) {
            out.push_str("(More further down: scroll, then read the page again.)\n");
        }
    }
    let text = field("text");
    if !text.is_empty() {
        out.push_str("\nText of the page:\n");
        out.push_str(text);
        out.push('\n');
    }
    out
}

/// A key the agent can press, as the browser's input wants it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Key {
    /// The `key` of a keyboard event: `Enter`, `a`.
    pub key: String,
    /// The physical key: `Enter`, `KeyA`.
    pub code: String,
    /// The Windows virtual-key code.
    pub virtual_key: u32,
    /// The text the key types, if any.
    pub text: Option<String>,
}

/// The key called `name` (`Enter`, `ArrowDown`, `a`…), or `None`.
pub fn key(name: &str) -> Option<Key> {
    let named = |key: &str, code: &str, virtual_key: u32, text: Option<&str>| Key {
        key: key.to_owned(),
        code: code.to_owned(),
        virtual_key,
        text: text.map(str::to_owned),
    };
    let lower = if name == " " {
        " ".to_owned()
    } else {
        name.trim().to_ascii_lowercase()
    };
    Some(match lower.as_str() {
        "enter" | "return" => named("Enter", "Enter", 13, Some("\r")),
        "tab" => named("Tab", "Tab", 9, None),
        "escape" | "esc" => named("Escape", "Escape", 27, None),
        "backspace" => named("Backspace", "Backspace", 8, None),
        "delete" | "del" => named("Delete", "Delete", 46, None),
        "arrowup" | "up" => named("ArrowUp", "ArrowUp", 38, None),
        "arrowdown" | "down" => named("ArrowDown", "ArrowDown", 40, None),
        "arrowleft" | "left" => named("ArrowLeft", "ArrowLeft", 37, None),
        "arrowright" | "right" => named("ArrowRight", "ArrowRight", 39, None),
        "home" => named("Home", "Home", 36, None),
        "end" => named("End", "End", 35, None),
        "pageup" => named("PageUp", "PageUp", 33, None),
        "pagedown" => named("PageDown", "PageDown", 34, None),
        "space" | " " => named(" ", "Space", 32, Some(" ")),
        _ => {
            let mut chars = name.chars();
            let (Some(c), None) = (chars.next(), chars.next()) else {
                return None;
            };
            let upper = c.to_ascii_uppercase();
            let (code, virtual_key) = if c.is_ascii_alphabetic() {
                (format!("Key{upper}"), u32::from(upper))
            } else if c.is_ascii_digit() {
                (format!("Digit{c}"), u32::from(c))
            } else {
                (String::new(), 0)
            };
            Key {
                key: c.to_string(),
                code,
                virtual_key,
                text: Some(c.to_string()),
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn arguments_go_in_as_json() {
        let script = call(
            TARGET,
            &json!({ "ref": "e1\"); alert(1); (\"", "select": false }),
        );
        assert!(script.starts_with("(function (arg)"));
        assert!(script.ends_with(r#"({"ref":"e1\"); alert(1); (\"","select":false})"#));
    }

    #[test]
    fn every_script_is_one_function() {
        for script in [SNAPSHOT, TARGET, POINTER, STATE, SCROLL] {
            assert!(script.starts_with("function ("));
            assert!(script.trim_end().ends_with('}'));
            assert_eq!(script.matches('{').count(), script.matches('}').count());
        }
    }

    #[test]
    fn a_snapshot_reads_as_a_list() {
        let text = describe(&json!({
            "title": "Patos",
            "url": "https://example.com/",
            "elements": ["[e1] link \"Inicio\" -> /", "[e2] text field \"Buscar\" (empty)"],
            "more": true,
            "text": "Hola",
            "ready": "complete",
        }));
        assert!(text.starts_with("Page: Patos\nAddress: https://example.com/\n"));
        assert!(text.contains("[e2] text field \"Buscar\" (empty)\n"));
        assert!(text.contains("More further down"));
        assert!(text.ends_with("Text of the page:\nHola\n"));

        let empty = describe(
            &json!({ "title": "", "url": "about:blank", "elements": [], "text": "", "ready": "loading" }),
        );
        assert!(empty.contains("still loading"));
        assert!(empty.contains("Nothing to click"));
    }

    #[test]
    fn named_keys_and_single_characters() {
        let enter = key("Enter").unwrap();
        assert_eq!((enter.code.as_str(), enter.virtual_key), ("Enter", 13));
        assert_eq!(enter.text.as_deref(), Some("\r"));
        assert_eq!(key("arrowdown").unwrap().key, "ArrowDown");
        assert_eq!(key("Esc").unwrap().key, "Escape");
        let a = key("a").unwrap();
        assert_eq!(
            (a.code.as_str(), a.virtual_key, a.text.as_deref()),
            ("KeyA", 65, Some("a"))
        );
        assert_eq!(key("7").unwrap().code, "Digit7");
        assert_eq!(key("ñ").unwrap().text.as_deref(), Some("ñ"));
        assert_eq!(key("F13"), None);
        assert_eq!(key(""), None);
        assert_eq!(key("ab"), None);
    }
}
