/**
 * Brings the library of DuckBord_MCP into `crates/duckbord-mcp`.
 *
 *   node scripts/duckbord-mcp.mjs ../DuckBord_MCP           copies it
 *   node scripts/duckbord-mcp.mjs ../DuckBord_MCP --check   says if it is the same
 *
 * It is a copy, not a Git dependency: that repository names its commits with
 * SHA-256, which Cargo cannot fetch yet. Changes are made there, never here.
 * Its program stays out: the one of this app is `src-tauri/src/bin/duckbord.rs`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [from, check] = process.argv.slice(2);
if (!from) {
  console.error('usage: node scripts/duckbord-mcp.mjs <DuckBord_MCP> [--check]');
  process.exit(2);
}
const to = path.resolve(import.meta.dirname, '../crates/duckbord-mcp');
const git = (...args) => execFileSync('git', ['-C', from, ...args], { maxBuffer: 1 << 26 });

// What is committed, not what someone is in the middle of writing.
const commit = git('rev-parse', 'HEAD').toString().trim();
const files = new Map();
for (const name of git('ls-files', 'src', 'catalog', 'tests/proof.txt')
  .toString()
  .trim()
  .split('\n'))
  if (name !== 'src/main.rs') files.set(name, git('show', `HEAD:${name}`).toString());

// Without its program, and without the profile: the one of the workspace counts.
const manifest = git('show', 'HEAD:Cargo.toml').toString();
const parts = manifest.split(/^(?=\[|# Agents start)/m);
files.set(
  'Cargo.toml',
  `# Copied from DuckBord_MCP by scripts/duckbord-mcp.mjs. Change it there.\n# Commit: ${commit}\n\n` +
    parts
      .filter((part) => !/^(\[\[bin\]\]|\[profile|# Agents start)/.test(part))
      .join('')
      .trimEnd() +
    '\n',
);

const read = (name) => {
  try {
    return fs.readFileSync(path.join(to, name), 'utf8').replaceAll('\r\n', '\n');
  } catch {
    return null;
  }
};
const here = fs.existsSync(to)
  ? fs
      .readdirSync(to, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        path.relative(to, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'),
      )
  : [];
const extra = here.filter((name) => !files.has(name));
const different = [...files].filter(([name, text]) => read(name) !== text).map(([name]) => name);

if (check) {
  for (const name of [...different, ...extra]) console.error(`different: ${name}`);
  process.exit(different.length || extra.length ? 1 : 0);
}
for (const name of extra) fs.rmSync(path.join(to, name));
for (const name of different) {
  fs.mkdirSync(path.dirname(path.join(to, name)), { recursive: true });
  fs.writeFileSync(path.join(to, name), files.get(name));
}
console.log(`${files.size} files of ${commit.slice(0, 12)}, ${different.length} changed`);
