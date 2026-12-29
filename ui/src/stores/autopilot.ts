/**
 * The autopilot: answers an AI agent that asks for permission, following
 * the user's rules.
 *
 * The rules are a Markdown file (see `crates/config/src/autopilot-template.md`):
 * sections "Permitir", "Rechazar" and "Preguntar", one rule per line,
 * `- acción: patrón`; or the same in English (`autopilot-template.en.md`):
 * "Allow", "Deny", "Ask", `- action: pattern`. Reading them is exact and the same every time: no
 * model guesses what a rule means, and nothing leaves the machine.
 *
 * How a request is decided:
 * 1. Some requests are always asked, whatever the rules say (`guardOf`):
 *    outside the project's folder, credentials, destructive commands, and
 *    what others will see of DuckBord.
 * 2. A matching "Rechazar" rule wins.
 * 3. Otherwise the most concrete matching rule, "Permitir" or "Preguntar"
 *    (a tie asks).
 * 4. Nothing matches: the user is asked, and offered the rule.
 *
 * Pure functions: the terminal pane reads the file and sends the keys.
 */
import { tr } from '../i18n';
import type { PermissionAction, PermissionRequest } from './permissions';

export type RuleSection = 'allow' | 'deny' | 'ask';
type RuleAction = Exclude<PermissionAction, 'otro'>;

export interface Rule {
  section: RuleSection;
  action: RuleAction;
  pattern: string;
  /** Its line in the file, from 1. */
  line: number;
  /**
   * The rule with the Spanish word of its action (`comando: npm test`),
   * whatever the language of the file: the same rule reads the same.
   * `shownRule` gives it in the language of the window.
   */
  text: string;
}

export interface RuleError {
  line: number;
  text: string;
  reason: string;
}

export interface Rules {
  rules: Rule[];
  errors: RuleError[];
}

/** Sections by their heading, without accents or case. English works too. */
const SECTIONS: Record<string, RuleSection> = {
  permitir: 'allow',
  allow: 'allow',
  rechazar: 'deny',
  deny: 'deny',
  preguntar: 'ask',
  ask: 'ask',
};
/** The actions by their word, in Spanish or in English. */
const ACTION_OF: Record<string, RuleAction> = {
  editar: 'editar',
  edit: 'editar',
  crear: 'crear',
  create: 'crear',
  borrar: 'borrar',
  delete: 'borrar',
  leer: 'leer',
  read: 'leer',
  comando: 'comando',
  command: 'comando',
  web: 'web',
  duckbord: 'duckbord',
};
const ENGLISH: Record<RuleAction, string> = {
  editar: 'edit',
  crear: 'create',
  borrar: 'delete',
  leer: 'read',
  comando: 'command',
  web: 'web',
  duckbord: 'duckbord',
};

/** The word of `action` in the language of the window. */
export const actionWord = (action: RuleAction): string => tr(action, ENGLISH[action]);

/** A rule (`comando: npm test`) with its action in the language of the window. */
export function shownRule(text: string): string {
  const colon = text.indexOf(':');
  const action = colon > 0 ? ACTION_OF[plain(text.slice(0, colon))] : undefined;
  return action ? `${actionWord(action)}: ${text.slice(colon + 1).trim()}` : text;
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

/** Reads the rules of a file. A line that is not a rule is reported with its number. */
export function parseRules(markdown: string): Rules {
  const rules: Rule[] = [];
  const errors: RuleError[] = [];
  let section: RuleSection | null = null;
  markdown.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(raw);
    if (heading) {
      section = SECTIONS[plain(heading[1]!)] ?? null;
      return;
    }
    const item = /^\s*[-*+]\s+(.*)$/.exec(raw);
    // Text outside the three sections, and paragraphs inside them, are notes.
    if (!item || section === null) return;
    const body = item[1]!.replace(/`/g, '').trim();
    const colon = body.indexOf(':');
    const action = ACTION_OF[plain(colon > 0 ? body.slice(0, colon) : '')];
    const pattern = colon > 0 ? body.slice(colon + 1).trim() : '';
    if (!action) {
      errors.push({
        line,
        text: raw.trim(),
        reason: tr(
          'empieza por una acción: editar, crear, borrar, leer, comando, web o duckbord',
          'start with an action: edit, create, delete, read, command, web or duckbord',
        ),
      });
    } else if (!pattern) {
      errors.push({
        line,
        text: raw.trim(),
        reason: tr('falta el patrón después de «:»', 'the pattern after «:» is missing'),
      });
    } else {
      rules.push({ section, action, pattern, line, text: `${action}: ${pattern}` });
    }
  });
  return { rules, errors };
}

/** `path` with forward slashes, without `./`. */
const slashes = (path: string) => path.replace(/\\/g, '/').replace(/^\.\//, '').trim();

const isAbsolute = (path: string) => /^([A-Za-z]:\/|\/|~)/.test(path);

/** A folder as written in paths here: forward slashes, no slash at the end. */
const folderOf = (path: string) => slashes(path).replace(/\/+$/, '');

/**
 * `target` relative to the project's folder `cwd`, or `null` when it is
 * outside it (or cannot be placed, like a path from home). A relative
 * `target` starts in `from`, the folder the agent works in: `app.css`
 * asked from the project's `src` is `src/app.css`, and from a folder
 * outside the project it is outside too.
 */
export function insideProject(
  target: string,
  cwd: string | null,
  from: string | null = cwd,
): string | null {
  let path = slashes(target).replace(/^["']|["']$/g, '');
  if (
    !isAbsolute(path) &&
    cwd &&
    from &&
    folderOf(from).toLowerCase() !== folderOf(cwd).toLowerCase()
  )
    path = `${folderOf(from)}/${path}`;
  if (isAbsolute(path)) {
    if (!cwd) return null;
    const root = folderOf(cwd);
    if (path.toLowerCase() === root.toLowerCase()) return '';
    if (!path.toLowerCase().startsWith(`${root.toLowerCase()}/`)) return null;
    path = path.slice(root.length + 1);
  }
  // "." stays and ".." goes up; climbing above the project leaves it.
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

/** A glob as a regular expression: `**` any folders, `*` inside one, `?` one character. */
function globRegex(pattern: string, slashIsSpecial: boolean): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i]!;
    if (char === '*') {
      const double = pattern[i + 1] === '*';
      if (double) i++;
      // "**/" also matches no folder at all.
      if (double && pattern[i + 1] === '/') {
        i++;
        source += '(?:.*/)?';
      } else source += double || !slashIsSpecial ? '.*' : '[^/]*';
    } else if (char === '?') source += slashIsSpecial ? '[^/]' : '.';
    else source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`, 'i');
}

/** Characters a pattern names outright: a rule that names more is more concrete. */
const concreteness = (pattern: string) => pattern.replace(/[*?]/g, '').length;

/** Whether `rule` covers `request`, whose paths are read as in `insideProject`. */
function covers(
  rule: Rule,
  request: PermissionRequest,
  cwd: string | null,
  from: string | null,
): boolean {
  if (rule.action !== request.action) return false;
  if (rule.action === 'comando')
    return globRegex(rule.pattern.trim(), false).test(request.target.trim());
  if (rule.action === 'duckbord') return globRegex(rule.pattern, false).test(request.target);
  if (rule.action === 'web') {
    const url = request.target.trim();
    if (rule.pattern.includes('/')) return globRegex(rule.pattern, false).test(url);
    const host = /^[a-z]+:\/\/([^/:?#]+)/i.exec(url)?.[1] ?? url;
    return globRegex(rule.pattern, false).test(host);
  }
  const path = insideProject(request.target, cwd, from);
  return path !== null && globRegex(slashes(rule.pattern), true).test(path);
}

/** Commands that are easy to regret: they are always asked. */
const DESTRUCTIVE = [
  /\brm\s+(-[a-z]*[rf][a-z]*\s+)+/i,
  /\brmdir\s+\/s\b/i,
  /\b(del|erase)\s+(\/[a-z]\s+)*\/[sq]\b/i,
  /\bRemove-Item\b.*-Recurse/i,
  /\bgit\s+push\b.*(--force|\s-f\b|--force-with-lease)/i,
  /\bgit\s+reset\s+--hard\b/i,
  /\bgit\s+clean\s+-[a-z]*f/i,
  /\bgit\s+(checkout|restore)\s+(--\s+)?\.(\s|$)/i,
  /\b(format|mkfs(\.\w+)?|diskpart|fdisk)\b/i,
  /\bdd\s+if=/i,
  /\b(shutdown|reboot|Stop-Computer|Restart-Computer)\b/i,
  /\bsudo\b/i,
  /\bchmod\s+-R\b/i,
  /\bdrop\s+(table|database)\b/i,
];

/** Names that hold credentials. */
const SECRETS =
  /(^|[\\/\s"'=])(\.env(\.[\w-]+)?|id_(rsa|ed25519|ecdsa)\w*|[\w-]*\.(pem|key|pfx|p12)|\.npmrc|\.pypirc|\.git-credentials|credentials(\.json)?|secrets?(\.\w+)?|\.ssh[\\/]|\.aws[\\/])($|[\\/\s"'])/i;

/** Tools of DuckBord with effects a rule should not decide: other people see them, or a board goes. */
const DUCKBORD_ASKED =
  /^(services_use|board_delete_request|board_archive_request|board_restore|app_settings)$/;

/** Absolute paths in a command. */
const ABSOLUTE_IN_COMMAND = /(?:^|[\s"'=(])((?:[A-Za-z]:[\\/]|~[\\/]|\/(?!dev\/null\b))[^\s"')]*)/g;

/**
 * Why `request` is always asked, whatever the rules say; `null` when the
 * rules may answer it.
 */
export function guardOf(
  request: PermissionRequest,
  cwd: string | null,
  from: string | null = cwd,
): string | null {
  const target = request.target;
  if (SECRETS.test(target)) return tr('toca credenciales', 'it touches credentials');
  if (request.action === 'comando') {
    if (DESTRUCTIVE.some((pattern) => pattern.test(target)))
      return tr('es un comando destructivo', 'it is a destructive command');
    for (const match of target.matchAll(ABSOLUTE_IN_COMMAND)) {
      if (insideProject(match[1]!, cwd, from) === null)
        return tr(
          'toca algo fuera de la carpeta del proyecto',
          'it touches something outside the folder of the project',
        );
    }
    return null;
  }
  if (request.action === 'duckbord')
    return DUCKBORD_ASKED.test(target)
      ? tr(
          'en DuckBord, lo que ven otras personas o quita un tablero lo decides tú',
          'in DuckBord, what other people see or what takes a board away is up to you',
        )
      : null;
  if (request.action === 'web' || request.action === 'otro') return null;
  return insideProject(target, cwd, from) === null
    ? tr('está fuera de la carpeta del proyecto', 'it is outside the folder of the project')
    : null;
}

export interface Decision {
  verdict: RuleSection;
  /** The rule that decided, when one did. */
  rule: Rule | null;
  /** Why, in a few words, for the log and the panel. */
  reason: string;
  /** Asked by a safety limit, whatever the rules say (`guardOf`). */
  guarded?: boolean;
}

/** Why `rule` decided, in words. */
const byRule = (rule: Rule) =>
  tr(
    `regla «${shownRule(rule.text)}» (línea ${rule.line})`,
    `rule «${shownRule(rule.text)}» (line ${rule.line})`,
  );

/**
 * What the autopilot does with `request`, given `rules`, the project's
 * folder `cwd` and the folder the agent works in, `from`.
 */
export function decide(
  request: PermissionRequest,
  rules: Rule[],
  cwd: string | null,
  from: string | null = cwd,
): Decision {
  if (request.action === 'otro') {
    return {
      verdict: 'ask',
      rule: null,
      reason: tr(
        'el piloto aún no sabe leer este tipo de petición',
        'the pilot cannot read this kind of request yet',
      ),
    };
  }
  const guard = guardOf(request, cwd, from);
  if (guard)
    return {
      verdict: 'ask',
      rule: null,
      reason: tr(`límite de seguridad: ${guard}`, `safety limit: ${guard}`),
      guarded: true,
    };
  const matching = rules.filter((rule) => covers(rule, request, cwd, from));
  const deny = matching.filter((rule) => rule.section === 'deny');
  if (deny.length) {
    const rule = deny.reduce((a, b) => (concreteness(b.pattern) > concreteness(a.pattern) ? b : a));
    return { verdict: 'deny', rule, reason: byRule(rule) };
  }
  const others = matching.filter((rule) => rule.section !== 'deny');
  if (!others.length)
    return {
      verdict: 'ask',
      rule: null,
      reason: tr('ninguna regla lo cubre', 'no rule covers it'),
    };
  const best = Math.max(...others.map((rule) => concreteness(rule.pattern)));
  const top = others.filter((rule) => concreteness(rule.pattern) === best);
  const rule = top.find((candidate) => candidate.section === 'ask') ?? top[0]!;
  return { verdict: rule.section, rule, reason: byRule(rule) };
}

/**
 * The rule the user is offered for `request`: as concrete as possible,
 * the file or the command itself, never a whole folder.
 */
export function proposeRule(
  request: PermissionRequest,
  cwd: string | null,
  from: string | null = cwd,
): string | null {
  if (request.action === 'otro' || !request.target) return null;
  if (request.action === 'comando') return `${actionWord('comando')}: ${request.target.trim()}`;
  if (request.action === 'duckbord') return `duckbord: ${request.target}`;
  if (request.action === 'web') {
    const host = /^[a-z]+:\/\/([^/:?#]+)/i.exec(request.target)?.[1];
    return host ? `web: ${host}` : null;
  }
  const path = insideProject(request.target, cwd, from);
  return path ? `${actionWord(request.action)}: ${path}` : null;
}

/** What the agent is told when the autopilot says no, so it can go on another way. */
export function rejectionMessage(decision: Decision): string {
  const shown = decision.rule ? shownRule(decision.rule.text) : null;
  const rule = shown
    ? tr(`la regla «${shown}» de mis reglas`, `the rule «${shown}» of my rules`)
    : tr('mis reglas', 'my rules');
  return tr(
    `El piloto automático de Terminal_Duck lo rechazó por ${rule}. Busca otra forma de hacerlo, o pídemelo explicando por qué.`,
    `The autopilot of Terminal_Duck rejected it by ${rule}. Look for another way to do it, or ask me for it explaining why.`,
  );
}
