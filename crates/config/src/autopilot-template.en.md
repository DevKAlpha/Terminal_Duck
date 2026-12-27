# Terminal_Duck autopilot

Rules for the terminal to answer by itself when an AI agent asks for permission.
Write one rule per line, like this: `- action: pattern`.

- Actions: `edit`, `create`, `delete`, `read`, `command` and `web`.
- Paths: relative to the folder of the project. `*` works inside a folder and `**` in any folder.
- Commands: the command as the agent asks for it, with `*` as a wildcard (`git push*`).
- Web: the domain (`docs.python.org`, `*.github.com`).

How it decides:

- A rule of «Deny» always wins.
- Between «Allow» and «Ask», the most concrete rule wins.
- What no rule covers is asked to you, and the terminal offers you the rule.
- You are always asked, whatever the rules say: anything outside the folder of the project, credentials (`.env`, keys) and destructive commands (`rm -rf`, `git push --force`, `git reset --hard`…).

## Allow

- edit: src/**/*.css
- create: src/**/*.css
- command: npm test
- command: npm run lint

## Deny

- command: git push*
- delete: **

## Ask

- edit: package.json
