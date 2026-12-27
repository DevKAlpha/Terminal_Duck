/**
 * The texts of `guideData.ts` in English. The commands, the patterns and
 * the order stay in `guideData.ts`: here are only the words, by the same
 * keys, or in the same order for the lists (a test checks both).
 */

import type { Family } from './guideData';

/** What each task does, by its Linux spelling. */
export const TASKS_EN: Readonly<Record<string, string>> = {
  ls: 'Lists the files of the folder',
  cat: 'Shows the content of a file',
  clear: 'Clears the screen',
  cp: 'Copies files or folders',
  mv: 'Moves files or renames them',
  rm: 'Deletes files',
  pwd: 'Shows which folder you are in',
  grep: 'Searches for a text inside files',
  which: 'Says where a program is installed',
  touch: 'Creates an empty file',
  ps: 'Lists the programs at work',
  kill: 'Stops a program at work',
  'ip addr': 'Shows the network addresses of the computer',
  ifconfig: 'Shows the network addresses of the computer',
  man: 'Shows the help of a command',
  history: 'Shows the earlier commands',
  traceroute: 'Shows the network path to another computer',
  diff: 'Compares two files',
  env: 'Shows the environment variables',
  less: 'Shows a long text screen by screen',
};

export const EVERYWHERE_EN: Readonly<Record<string, string>> = {
  cd: 'Changes folder',
  echo: 'Writes a text on the screen',
  mkdir: 'Creates a folder',
  rmdir: 'Deletes an empty folder',
  exit: 'Closes this terminal',
};

export const PROGRAMS_EN: Readonly<Record<string, string>> = {
  git: 'Keeps versions of your code and shares them',
  'git status': 'Shows which files changed',
  'git add': 'Prepares changes for the next commit',
  'git commit': 'Saves the prepared changes in the history',
  'git push': 'Sends your commits to the server',
  'git pull': 'Brings the changes of the server and applies them',
  'git clone': 'Downloads a repository',
  'git switch': 'Changes branch',
  'git checkout': 'Changes branch or recovers files',
  'git branch': 'Lists the branches or creates one',
  'git merge': 'Joins another branch with the current one',
  'git log': 'Shows the history of commits',
  'git diff': 'Shows the changes line by line',
  'git stash': 'Puts the unsaved changes aside for later',
  'git fetch': 'Brings the changes of the server without applying them',
  'git init': 'Turns the folder into a repository',
  'git restore': 'Discards the changes of a file',
  npm: 'Package manager of Node.js',
  'npm install': 'Installs the dependencies of the project',
  'npm run': 'Runs a script of package.json',
  'npm run dev': 'Starts the project in development mode',
  'npm run build': 'Makes the final version of the project',
  'npm test': 'Runs the tests of the project',
  'npm start': 'Starts the project',
  npx: 'Runs an npm package without installing it',
  node: 'Runs JavaScript',
  python: 'Runs Python',
  python3: 'Runs Python',
  pip: 'Installs Python packages',
  docker: 'Runs applications in containers',
  'docker ps': 'Lists the containers at work',
  'docker images': 'Lists the downloaded images',
  'docker run': 'Creates a container and starts it',
  'docker build': 'Builds an image from a Dockerfile',
  'docker logs': 'Shows what a container has written',
  'docker exec': 'Runs a command inside a container',
  'docker stop': 'Stops a container',
  'docker compose up': 'Starts the services of docker-compose.yml',
  'docker compose down': 'Stops those services and removes them',
  cargo: 'Builds and manages Rust projects',
  'cargo build': 'Builds the project',
  'cargo run': 'Builds the project and runs it',
  'cargo test': 'Runs the tests of the project',
  code: 'Opens Visual Studio Code',
  ssh: 'Opens a terminal on another computer',
  curl: 'Downloads from or sends data to a web address',
  ping: 'Checks whether another computer answers on the network',
  whoami: 'Shows your user name',
  hostname: 'Shows the name of this computer',
  winget: 'Installs programs on Windows',
  'winget install': 'Installs a program',
  'winget search': 'Searches for a program to install it',
  'winget upgrade': 'Updates the installed programs',
};

const USE_WINGET = 'On Windows, winget is used.';

export const LINUX_ONLY_EN: Readonly<Record<string, { about: string; onWindows: string }>> = {
  sudo: {
    about: 'Runs a command as administrator',
    onWindows: 'On Windows, open the terminal as administrator.',
  },
  apt: { about: 'Installs programs on Debian and Ubuntu', onWindows: USE_WINGET },
  'apt-get': { about: 'Installs programs on Debian and Ubuntu', onWindows: USE_WINGET },
  dnf: { about: 'Installs programs on Fedora', onWindows: USE_WINGET },
  pacman: { about: 'Installs programs on Arch Linux', onWindows: USE_WINGET },
  chmod: {
    about: 'Changes who can read, change or run a file',
    onWindows: 'It works in a WSL or Git Bash tab.',
  },
  chown: { about: 'Changes the owner of a file', onWindows: 'It works in a WSL tab.' },
  systemctl: {
    about: 'Starts, stops and checks services of the system',
    onWindows: 'In PowerShell, Get-Service is used.',
  },
};

export const ORIGIN_EN: Readonly<Record<Family, string>> = {
  posix: 'Linux',
  cmd: 'Windows cmd',
  powershell: 'PowerShell',
};

/** What each rewrite says, in the order of `REWRITES`. */
export const REWRITES_EN: readonly string[] = [
  'In PowerShell, ls does not understand those options. With -Force it also shows the hidden files.',
  'In PowerShell, deleting a folder with all its content is written with -Recurse -Force.',
  'In PowerShell, the option to delete without asking is -Force.',
  'In PowerShell, where filters lists. To know where a program is, Get-Command is used.',
  'In PowerShell, an environment variable is written with $env: before the name.',
  'Windows PowerShell does not understand &&. Commands are chained with ; (the second runs even if the first fails).',
  'In cmd, an environment variable is created with set.',
  'Here set does not create environment variables. export is used.',
  'A space is missing between cd and the two dots.',
];

const DELETES_WITHOUT_ASKING =
  'It deletes whole folders without asking and without going through the recycle bin. Check the path before pressing Enter.';
const RUNS_A_DOWNLOAD =
  'It runs a program just downloaded from the internet, without you having seen it. Do it only if you trust the site.';

/** What each danger says, in the order of `DANGERS`. */
export const DANGERS_EN: readonly string[] = [
  DELETES_WITHOUT_ASKING,
  DELETES_WITHOUT_ASKING,
  DELETES_WITHOUT_ASKING,
  DELETES_WITHOUT_ASKING,
  'It overwrites the history of the server and can delete the work of other people. --force-with-lease is safer.',
  'It discards the changes you have not saved in a commit. They cannot be recovered.',
  'It deletes the files Git does not track. They do not go through the recycle bin.',
  'It gives full permission over those files to any user of the computer.',
  RUNS_A_DOWNLOAD,
  RUNS_A_DOWNLOAD,
  'It writes straight onto a disk and deletes what it holds.',
  'It formats a disk and deletes what it holds.',
  'It formats that drive and deletes all its content.',
];

/** The tips of the first prompt, in the order of `TIPS`. */
export const TIPS_EN: readonly string[] = [
  'Type a command and press Enter. While you type, this line tells you what it does.',
  'Tab (or the → arrow) completes the command suggested in grey.',
  'The Tab key completes names of files and folders.',
  'The ↑ arrow brings back the previous command.',
  'Ctrl+C stops the program at work.',
  'If this line suggests a change, Ctrl+. applies it.',
  'Ctrl+Shift+T opens another terminal. Ctrl+Tab changes from one to another.',
  'Ctrl++ and Ctrl+- change the size of the text.',
  'Select part of the command with the mouse and press Delete to remove it.',
  'A command that starts with a space is not kept among the remembered ones.',
];
