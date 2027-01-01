<div align="center">

<img src="src-tauri/icons/icon.png" alt="Terminal_Duck logo: a rubber duck with a top hat" width="140">

# Terminal_Duck

[Español](README.md) · **English**

**The terminal that explains what you type.**

A desktop terminal for Windows and Linux that works with your shells, with Git and with AI agents such as Claude Code, and that helps whoever is starting out.

[![Published version](https://img.shields.io/github/v/release/DevKAlpha/Terminal_Duck?label=version&color=3b82f6)](https://github.com/DevKAlpha/Terminal_Duck/releases/latest)
[![Platforms: Windows and Linux](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20Linux-555)](#install)
[![Made with Rust and Tauri 2](https://img.shields.io/badge/made%20with-Rust%20%2B%20Tauri%202-orange)](#architecture)
[![Signed updates](https://img.shields.io/badge/updates-signed-2ea44f)](#updates)

[**Download**](https://github.com/DevKAlpha/Terminal_Duck/releases/latest) · [Install](#install) · [What it does](#what-it-does) · [User guide](#user-guide) · [Under the hood](#under-the-hood) · [Contributing](#contributing)

<img src="assets/terminal-duck.png" alt="The Terminal_Duck window in a project with Git: after a git status, the help line warns that in PowerShell ls does not understand -la and suggests ls -Force" width="880">

</div>

> The screenshots show the app in Spanish. The app speaks Spanish and English: see [Language](#language).

## What it is for

A terminal is the window where you give orders to the computer by typing: install a program, start a web project, save changes in Git or work with an AI agent. It is very powerful, but it explains nothing: if you mistype a command, or type one from another system, it only answers with an error.

Terminal_Duck is a complete terminal, with the same shells as always, and three ideas on top:

- **It explains what you type.** While you type, a line under the terminal says what the command does. It warns if it belongs to another system (`cls` on Linux, `ls -la` in PowerShell), if it looks like a typo (`gti`) or if it is one of those you regret (`rm -rf`), and it suggests the change. It also suggests in grey the commands you already used.
- **It orders your work by projects.** Each project is a folder with its terminals, and when the app opens again they are still there. Sets put together the terminals you choose, of a project or of «General», for example an agent and the server it tests. You can see two terminals side by side, with the folder and the Git branch always in sight.
- **It is a good place for your AI agents.** It opens Claude Code, Codex, Gemini CLI, OpenCode or GitHub Copilot CLI from a menu, and installs them if they are missing. It passes your screenshots to them as pictures and turns their links and paths into clicks.

The help uses neither the internet nor AI, and nothing you type leaves your computer. The terminal opens no ports, and it only connects to GitHub to look for new signed versions.

## How it works

1. **You open the app.** It finds the shells you have (PowerShell, cmd, Git Bash, WSL, bash, zsh or fish) and opens yours. It brings no shell of its own: it is your usual shell, in a better window.
2. **You type.** Each shell leaves an invisible mark after its prompt, and with it the terminal knows which part of the screen is your command. It compares it with its list of commands and with the programs of your computer, and helps you in the bottom bar.
3. **You press Enter.** Your shell runs the command, not the terminal. If it takes a while, a duck swims in the bottom bar with the time it has taken.
4. **You read the output.** Web addresses and paths that exist on your computer become links: a click opens the web page or shows the file in the file explorer. A click never runs a file.
5. **You go on where you left off.** Projects, terminals, look and remembered commands are saved in text files you can read.

Inside, it is a [Tauri 2](https://tauri.app) application: a Rust core that handles the shells, and a React window with [xterm.js](https://xtermjs.org) that draws them. The details are in [Under the hood](#under-the-hood).

## Install

Version 0.3A. Installers and package managers only accept numbers, so there it shows as 0.3.0.

There are two ways on each system: with a command or with an installer. Both install the same, complete: the application and what it needs to work. The files are on the [releases](https://github.com/DevKAlpha/Terminal_Duck/releases/latest) page.

### Windows

With a command, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/DevKAlpha/Terminal_Duck/main/install/install.ps1 | iex
```

Or with the installer: download `terminal-duck-setup-x64.exe` and open it.

- It installs in `C:\Program Files (x86)\Terminal_Duck`, for the whole computer. Windows asks for administrator permission: in that folder no other program can change the files of the application. The installer lets you choose another folder.
- It includes WebView2, the Windows component that draws the window, in case your computer does not have it. It is the only thing the application needs.
- It creates the «Terminal_Duck» shortcut in the Start menu, and it uninstalls from «Installed apps».
- It brings the `duckbord` program next to the terminal, for the boards of [DuckBord](#duckbord-your-boards-in-the-terminal). An update replaces it even if an agent has it open.
- The installer carries the duck icon and its own pictures on the welcome page and on each step. It speaks Spanish or English, by the language of Windows.
- The installer is not signed yet. Windows may show the «Windows protected your PC» notice: press «More info» and «Run anyway».

### Linux

With a command:

```sh
curl -fsSL https://raw.githubusercontent.com/DevKAlpha/Terminal_Duck/main/install/install.sh | sh
```

The command chooses the package of your distribution and installs it with your package manager, which adds the dependencies (WebKitGTK and GTK):

| Distribution               | Package                         | Installed with           |
| -------------------------- | ------------------------------- | ------------------------ |
| Debian, Ubuntu, Mint       | `terminal-duck-amd64.deb`       | `apt-get`                |
| Fedora, RHEL, openSUSE     | `terminal-duck-x86_64.rpm`      | `dnf`, `yum` or `zypper` |
| Any other, or without root | `terminal-duck-x86_64.AppImage` | copied to `~/.local/bin` |

You can also download the package and install it yourself: `sudo apt install ./terminal-duck-amd64.deb` or `sudo dnf install ./terminal-duck-x86_64.rpm`. The AppImage carries inside everything it needs and does not install: give it permission to run and open it.

- `sh install.sh --appimage` uses the AppImage even if there is a package manager: it asks for no password and does not touch the system.
- For now there are packages only for x86_64 computers.

### What the install commands do

Running a command downloaded from the internet deserves distrust, this one too. Both are short and are in the `install/` folder of this repository (`install.ps1`, `install.sh`): you can read them first, or download them and run them in two steps.

- They download the installer of the latest version and the `SHA256SUMS` file, only over https.
- They check that the installer matches its SHA-256 sum. If it does not match, they install nothing.
- They install nothing else and change no settings of the system.
- They speak Spanish if the system is in Spanish, and English otherwise.
- That sum protects from a download broken or altered on the way. It does not protect if somebody changed the files published in the repository.
- To install offline, put the installer and `SHA256SUMS` in a folder and pass it: `.\install.ps1 -Source C:\folder` or `sh install.sh --from /folder`.

## Updates

The terminal updates itself from the releases of this repository: there is no need to install it again.

1. When it opens, and every 6 hours, it looks whether the latest release brings a new version.
2. If there is one, an icon with a blue dot shows at once at the top right, next to the help button («?»).
3. It downloads in the background, with its progress in that icon, and its signature is checked. A file without the signature of Terminal_Duck is thrown away.
4. When it is ready, from that icon you can install it now or leave it for later. «Install now» closes the open terminals and opens the application again with your projects.
5. If you do nothing, it installs by itself when the terminal closes: the next time you open it, it is already the new version.
6. The first time you open the new version, the «What's new» window explains each addition, change and fix, and what you should know if you come from the previous one.

- **«Updates»**, in «Settings» of the sidebar, shows the installed version, whether there is a new one and how its download goes. «Check now» looks at once, and says why when something fails.
- The same icon tells you about new versions of [BrowserSkynnet](https://github.com/DevKAlpha/BrowserSkynnet_MCP), if it is installed. «Update BrowserSkynnet» changes it without closing terminals or stopping agents, and it is never installed unless you press it. That program does the search, the signature check and the change, with `browser-skynnet update`.
- Your settings, your projects and your history are not touched.
- «What's new» comes inside the app, with the notes of the installed version, in the language of the app: it needs no internet. It shows only once per version, and never the first time you open the app on a computer. «What's new», at the foot of the guide (`?`), opens it again with every version since 0.3A, and «More in the help» takes you from each change to its topic of the guide.
- On Windows the installer asks for administrator permission, because the program is in a folder only an administrator can change. On Linux, with `.deb` or `.rpm`, it asks for your password with the window of the system; the AppImage is replaced without asking anything.
- Only the release marked as «Latest» counts. A draft or a pre-release reaches nobody.
- 0.1A does not bring the updater: from it, the next version is installed by hand once.
- So that the terminal never connects to GitHub by itself, turn off «Look automatically» in «Updates», or write `check = false` in the `[updates]` section of the settings. «Check now» still works.
- The copy for tests (built with `--features qa`) only tells: it neither downloads nor installs, because what is published is the real application.

## What it does

### For typing commands

- **Help line:** what the command does, whether it belongs to another system, whether it looks like a typo or whether it is easy to regret. `Ctrl+.` applies the change it suggests.
- **Suggestions in grey** from your earlier commands, which `Tab` or `→` complete. Without history, it suggests common commands.
- **Linux commands** (`grep`, `ls`, `cat`, `touch`…) also in PowerShell and cmd, with the tools of Git for Windows.
- **Select as in a chat:** `Shift` and the arrows select (with `Ctrl`, by words); `Delete` or `Backspace` delete the selection and typing over it replaces it. Also what you select with the mouse.
- **Missing tools:** it recommends the ones your project asks for and the ones the agents need, among 14 common ones (Git, Node.js, Python, Docker, Rust, Go…), and installs them with a click, in a tab where you see the command.
- **A swimming duck** in the bottom bar while a long command works, with the time it has taken. A small one, on the tab and in the sidebar of each terminal, says what it does: it swims while it works (an AI agent too), works as an engineer, with a hard hat and a spanner, while something installs, looks at a «?» while an agent asks you something to go on, jumps and squeaks among sparkles when an agent finishes, and sleeps after a minute with nothing at work.

### For organising yourself

- **Projects:** folders with their terminals, in a sidebar. They are kept between sessions.
- **Sets:** the terminals you choose with `Ctrl+click` or `Shift+click`, of a project or of «General», together in a group, one by one with tabs. They are saved with their group.
- **Tabs:** one session per tab, be it a shell or an AI agent. They are dragged to put them in order, and 4 fit in sight on a laptop and 5 on a desktop.
- **Split view:** two terminals side by side; for example, an agent on one side and your shell on the other.
- **Back where you left off:** when the app opens, the same tabs, each in its folder, with the text it had and each agent in its conversation.
- **Where you are:** under each terminal, the folder, its Git branch and a button that opens it in the file explorer.
- **Cinema Duck, paused:** it is to become an app of its own. For now its button shows greyed and its shortcut does nothing.
- **Help at hand:** keyboard shortcuts for everything, all of which can be changed (`F1` shows them), and a guide inside the app (`?` button), with the commands of your skills and your MCP servers.
- **Log and faults:** the terminal writes down its faults and what is slow, and a red dot on `?` tells about new ones. From the guide you check it with a click and prepare a GitHub issue with the report.
- **What's new:** when a new version opens, a window explains each addition, change and fix, with its shortcuts and its lines of settings.
- **Your shell:** the first time, the terminal asks which shell to open by default. «Default shell», in «Settings» of the sidebar, changes it.
- **Settings in one button:** at the foot of the sidebar, «Settings» gathers templates, shell, language, start folder, shortcuts, extensions and updates, with the switch «Agents» at the top of the extensions, in «For your agents». The bar writes with a smaller letter, so that more rows fit.

### For working with AI agents

- **Known agents:** Claude Code, Codex, Gemini CLI, OpenCode and GitHub Copilot CLI. It opens the installed ones and installs the missing ones, in a tab where you see the command. You can add any other.
- **Pictures and screenshots:** `Ctrl+V` passes the agent a picture or a screenshot (`Windows+Shift+S`) as a picture, with its real thumbnail over the terminal, which goes on its own after 5 seconds. Several pile up like cards.
- **Files:** pasted or dropped on the window, they come in as paths, with the quotes of your shell.
- **Links:** addresses and paths open with a click, also the ones Claude Code marks even if they take several rows.
- **Several lines:** `Shift+Enter` writes a new line without sending the message.
- **Select in the message:** in Claude Code, `Shift` and the arrows or the mouse select part of the message; `Delete` or `Backspace` delete it and typing over it replaces it.
- **Duck notice:** when an agent waits for your answer (a permission, approving its plan or a question with options), a rubber duck squeaks, a yellow number shows on its tab, on its project and on the taskbar, and the system tells you if the window is not the one you use. When it finishes its work, it tells you the same, with «:D» instead of the number, and if it ends in an error, with a red «:(».
- **Side panel:** to the right of the terminals, three tabs: the code the agent writes, with what changed highlighted; a browser your agents use as a tool, with their pointer in sight, and what they do in BrowserSkynnet, in the background (Windows); and DuckBord.
- **Ready from the start:** the first time you open the app, it turns on the tools of the agents («Agents» and «Agents and other terminals» of DuckBord), except the ones you already touched. If you turn one off, it does not come back on.
- **Terminals that work together:** the agents of your terminals see each other, read what the others show, send messages and open another terminal with a task, whatever their set or their agent. A duck with a letter flies from one to the other with each message (Windows).
- **Extensions:** in «Settings» of the sidebar, it gathers what you added from third parties to your agents and to the app (MCP servers, plugins, skills, hooks, extensions) and the libraries of the project, with what deserves a look: keys written in files, packages without a fixed version, commands that run by themselves. It tries an MCP server and searches for known vulnerabilities only when you ask.
- **DuckBord:** the whole of DuckBord in the side panel, at the board of the project, and your boards at hand for the agents and any terminal, without opening its window.
- **Autopilot:** it answers the agents for you by your rules, written in a `.md` file, and asks you what they do not cover. If you plan with Claude Code, it offers to prepare those rules from the plan.

### Your way

- **Nine look templates**, each with its letter, its colours and its duck, applied with a click.
- **One letter in the whole app:** bars, tabs, sidebar, panels, menus, help and windows write with the letter of the template, the one the terminal uses. Out of the factory, the pixel Unifont.
- **Pixel icons:** the icons of the whole app are drawn dot by dot, like the duck, in the colour of the text and a little smaller than its letter. Each dot takes whole pixels of the screen, at any scale, so that they look sharp.
- **A commented settings file:** theme, colours, font, cursor and background picture. Changes show on saving.
- **Router console look out of the factory:** in the terminal, pixel letter (Unifont) white on black, with colour only where needed.
- **Zoom** with the keyboard, and full screen.
- **In Spanish or in English:** the first time you choose the language, and «Language», in «Settings» of the sidebar, changes it at once. The help, the news, the notices and the comments of the settings file speak the chosen language.

### Safe by design

- **Pasting runs nothing:** what is pasted comes in without control characters, so a text copied from a web page cannot run anything by itself.
- **Nothing behind your back:** the terminal opens no ports and runs nothing you did not ask for, and each install shows in its tab.
- **History with a filter:** it does not keep what looks like a password or a token.
- **Signed updates:** it updates itself, and only accepts versions with the signature of Terminal_Duck.
- **A log that does not leave your computer:** it never writes down what you type or what the terminals show, it covers keys and your user name, and it is only shared if you send the report.

<p align="center">
  <img src="assets/plantillas.png" alt="The templates menu: nine looks, each with its duck, its colours and its letter" height="360">
  <img src="assets/ayuda.png" alt="The guide of the ? button, open on the topic of AI agents" height="360">
</p>

## User guide

Everything the terminal does, topic by topic. Inside the app, the `?` button of the tab bar sums up the same and `F1` shows the shortcuts.

### Shortcuts

`F1` shows this list inside the terminal. Out of the factory, almost all are `Ctrl+Shift` plus a letter: a terminal cannot send those combinations to a shell, so no shortcut takes a key away from a program.

**All of them can be changed**, copy, paste and the typing ones too. In the `F1` list, «Change» next to a shortcut and press the new combination. The terminal checks it:

- A combination another shortcut already uses is not saved, and it tells you which one uses it.
- A key that only types (a letter, `Enter`) and `Ctrl+C` cannot be shortcuts.
- If the shell or the agents also use the combination (`Ctrl+K`, for example), it warns you and you decide.

It is saved in the `[shortcuts]` section of the settings file, which you can also edit by hand. «Reset» brings a shortcut back to its factory combination, and «Reset all», all of them. The titles of the buttons and the `?` guide always show the current combination.

```toml
[shortcuts]
toggle-sidebar = "Ctrl+Alt+B"   # the action and its combination
paste = "Ctrl+Shift+V"          # paste only with this one
go-to-tab = "Alt+1-9"           # go to terminal 1 to 9
```

The table shows the factory ones:

| Shortcut                         | Action                                                        |
| -------------------------------- | ------------------------------------------------------------- |
| `Ctrl+Shift+T`                   | New tab with the default shell, without asking                |
| `Ctrl+Shift+W`                   | Close tab                                                     |
| `F2`                             | Rename the terminal in use, on its tab                        |
| `Ctrl+Tab` / `Ctrl+Shift+Tab`    | Next / previous tab, inside the project                       |
| `Ctrl+Shift+PageUp` / `PageDown` | Move the tab in use to the left / right, in its group         |
| `Ctrl+Shift+B`                   | Show or hide the projects bar                                 |
| `Ctrl+Shift+D`                   | Split view: two terminals side by side, or back to one        |
| `Ctrl+Shift+K`                   | Side panel: the code the agent writes and its browser         |
| `Ctrl+Shift+E`                   | Pass the keyboard to the other half                           |
| `Ctrl+Shift+←` / `Ctrl+Shift+→`  | Give more room to the right / left half                       |
| `F11`                            | Full screen                                                   |
| `Ctrl+1` … `Ctrl+9`              | Go to terminal 1 to 9 of the project                          |
| `Ctrl+Shift+↓` / `Ctrl+Shift+↑`  | Next / previous project                                       |
| `Ctrl+Shift+N`                   | New project                                                   |
| `Ctrl+Shift+M`                   | New terminal menu: choose a shell or an AI agent              |
| `Ctrl+Shift+P`                   | Look templates menu                                           |
| `Ctrl+Shift+S`                   | Open the settings file                                        |
| `Ctrl+Shift+O`                   | Open the current folder in the file explorer                  |
| `Ctrl+Shift+R`                   | Cinema Duck menu (SSH), paused                                |
| `Ctrl+Shift+A`                   | Autopilot of the terminal: turn on or off                     |
| `Ctrl+Shift+L`                   | See everything the agent folded or cut                        |
| `F1`                             | Show or hide the list of shortcuts                            |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0`   | Bigger / smaller / normal text                                |
| `Ctrl+Shift+C`                   | Copy                                                          |
| `Ctrl+C`                         | Copy if there is selected text; if not, interrupt the program |
| `Ctrl+V` / `Ctrl+Shift+V`        | Paste text, files or a picture                                |
| `Tab` or `→`                     | Accept the command suggested in grey                          |
| `Ctrl+.`                         | Apply the change the help line suggests                       |
| `Ctrl+←` / `Ctrl+→`              | Select the command character by character                     |
| `Ctrl+↑` / `Ctrl+↓`              | Select by rows, if the command takes several                  |
| `Ctrl+Home` / `Ctrl+End`         | Select up to the start / the end of the command               |
| `Delete` or `Backspace`          | Delete the selection of the command                           |
| `Shift+Enter`                    | New line without sending, in AI agents                        |
| Click on a link                  | Open a web address in the browser                             |
| Click on a path                  | Show the file or the folder in the file explorer              |
| Double click on a name           | Rename a tab, a project or a set                              |

### Name and colour of each terminal

**The name by what it does.** A terminal you have not named is called after what it does, and changes by itself:

- With an AI agent, the task the agent itself gives the terminal. Claude Code sums it up in a few words («Fix the login»). Until it gives one, the name of the agent.
- With a command at work, the command: «npm run dev». If it is very long, it is cut.
- At the prompt, the name of the shell, as always.
- Only the titles an agent sets count: the ones shells set (Git Bash sets its folder) or other programs do not change the name.

The `title` template of `[tabs]` chooses how it is written, with gaps the app fills:

```toml
[tabs]
title = "{agent}: {task}"
```

| Gap         | What it puts                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------- |
| `{task}`    | What it does: the task of the agent, if not, the command at work, and at the prompt, the shell |
| `{agent}`   | The open agent, for example «Claude Code»                                                      |
| `{command}` | The command at work                                                                            |
| `{shell}`   | The name of the shell, or the one its template gives it                                        |

- The gaps also have Spanish names: `{tarea}`, `{agente}` and `{comando}`.
- An empty gap takes away the separator next to it: with that template and no agent, the tab says «npm run dev», not «: npm run dev».
- By default it is `"{task}"` (`"{tarea}"` in a Spanish file). With `"{shell}"`, tabs are called as before.

**Renaming.** Each terminal is called what you want, and the name you choose wins: it no longer changes with what it does.

- `F2` renames the terminal in use, on its tab.
- Also a double click on its tab or on its row of the sidebar, or the pencil that shows when the mouse goes over its row.
- In the sidebar, `F2` on a name that has the keyboard renames that one, also a project or a set.
- `Enter` or leaving the box saves the name. `Esc` leaves it as it was. An empty name takes yours away: it is called after what it does again.
- The terminals of a template, of «Install», of a remote connection and of an agent of your own settings (`[[agents]]`) already bring their name, and keep it.
- The name is saved with its project or its set.
- `F2` no longer reaches the shell. PowerShell 7 uses it to change the view of its predictions: if you use it, choose another key in the list of shortcuts (`F1`).

**The folder on the tab.** After the name, each tab says which folder its terminal works in: «PowerShell · ui/src».

- Inside its project, the path is written from the project, and the folder of the project, by its name: «PowerShell · Terminal_Duck». Outside, as in the bottom bar: «~/Downloads».
- With an AI agent, the folder of the agent, the same one «File explorer» opens.
- It changes with each `cd`, and a tab that has not started yet shows where the previous session left it.
- If it does not fit, it is cut from the start, and the name shows before the folder. With the mouse over it, it shows whole.
- A name you choose carries it too. This takes it away:

```toml
[tabs]
show_folder = false
```

**The colour of the agent.** While an AI agent is open in a terminal, its tab and its row of the sidebar carry its colour, in a soft tone with a thin border.

- Claude Code terracotta, Codex green, Gemini CLI blue, OpenCode cyan and GitHub Copilot CLI purple.
- The colour shows when the agent opens and goes away when you leave it. Meanwhile it does not change, whether it works, asks or waits: the duck says that.
- A shell, a script or a command of the system do not change colour.
- The agent is recognised by the command that opens it, so the prompt marks of the shell are needed, as for its notices.

**Cards and tabs.** In the sidebar, each terminal of a project or of «General» is a card, with a gap between one and the next. The terminals of a set form a single card, divided in parts: each part carries the colour of the agent open in it and a bar of that colour on the left. The tabs at the top are separated too, with their top corners rounded.

**Ordering and seeing the tabs.** Drag a tab, or a terminal in the sidebar, to move it within its project, its set or «General». A line marks where it lands and `Escape` leaves it where it was. Both bars show the same order, which is saved with the session. `Ctrl+Shift+PageUp` and `Ctrl+Shift+PageDown` move the terminal in use with the keyboard. The tab bar shows 4 at once on a laptop screen and 5 on a desktop one, of 1600 px or more. With more, those fill the row and the others are reached by scrolling it.

### Projects

A project is a folder with its terminals, like a folder of conversations. They are created with the `+` of the sidebar, which asks for the folder.

- The terminals of a project start in its start folder: its folder, or another one you choose (see «Start folders»).
- The tab bar shows the project you have open. The sidebar shows all of them.
- With many terminals or projects, both scroll: with the mouse wheel, the tab bar too, or by dragging a thin bar that shows when the mouse goes over and takes no room. The edge where more are left fades out, and the open terminal always stays in sight. A tab narrows down to a few letters before the bar scrolls.
- Changing project stops nothing: what runs in the others keeps running.
- When the app opens again, everything comes back as it was (see [When the app opens again](#when-the-app-opens-again)).
- «General» groups the terminals that belong to no project. It comes back with the session, but it is not saved as a project.
- Removing a project closes its terminals, also those of its sets. The folder is not touched.

The list is saved (names, folders, what each terminal runs and where it starts). The text of the terminals goes apart, with the session, and only on this computer.

### Start folders

Each new terminal starts right in its folder, without having to type `cd`:

- **General:** in the start folder. «Start folder», in «Settings» of the sidebar, shows the one chosen (`~` is your user folder), and its menu changes it («Choose another folder…») or goes back to your user folder. It is also `start_folder` in the settings file.
- **A project:** in its folder, or in another one you choose for it, for example a subfolder. The folder button of its row, with the mouse over it, changes it. Terminals already open do not move.

**On closing the app.** The session saves the folder of each terminal, so the app closes without asking. Only if the session cannot be written and some terminal is in another folder than the one it would start in next time (you did `cd`), it asks before closing: «Save the folders for next time?».

- It lists each terminal of a project with the folder it is in, ticked. The ones you leave ticked will start there when the app opens; the others, in the folder of their project.
- A terminal of «General» is not saved, so its folder is offered as the start folder of General, unticked.
- «Save and close», «Close without saving» or «Cancel», which leaves the app open.
- «Do not ask again» turns it off. «Start folder», in its part «On closing the app», turns it on again.
- Only the folders of this computer count: a terminal inside WSL or connected to another machine is not offered.

A terminal starts only in the folder of a project, in the start folder you chose for it, in the start folder of General, in a folder you saved on closing, in the one the previous session was in or, outside projects, in your user folder. If the saved folder no longer exists, it starts in the folder of its project. A terminal of a project never starts in your user folder: if the folder of the project no longer exists, it does not start and says so.

### Sets

A set puts together some terminals of a project, or of «General», to work with them at once: for example, an agent and the server it tests. It is an option: a group needs none. In the sidebar, sets hang from their group, before its other terminals.

- **Choosing terminals.** In the sidebar or in the tabs, `Ctrl+click` chooses one more terminal, or lets it go, and `Shift+click` chooses all those between the last one chosen and that one. The first `Ctrl+click` also chooses the terminal on screen. Choosing does not change what you see. A normal click lets them all go.
- **Creating at once.** The new set button, in the row of each project, makes a set with one terminal of the default shell and leaves its name ready to type. A project can have as many sets as you want.
- **Renaming.** A double click or `F2` on the row of a set.
- **Creating.** With two or more terminals of a project chosen, the line under the tabs offers «Create set». Type its name, or leave the one it suggests, and `Enter` creates it. «Cancel» lets the chosen ones go. The terminals keep running: they do not restart, and they can come from another set of the project.
- **Only of its group.** The chosen terminals are of a single project, or all of «General»: a `Ctrl+click` in another group starts again there.
- **In General.** «General» has sets too, with its new set button in its row. They are saved in `workspace.json` (`general_sets`), and their terminals come back to them when the app opens. Theirs start in the start folder, like the others of «General».
- **Opening terminals.** The `+` of its row opens a new terminal in the set, in the folder of the project.
- **Moving a terminal.** With the mouse over a terminal of the sidebar, its set button moves it to another set of its project, or takes it out of its own. It keeps running: it does not restart. A set left without terminals because they went elsewhere disappears; one whose terminals you closed stays in the list.
- **Moving around.** The tab bar shows the open set, one terminal at a time, like a project. `Ctrl+Tab` goes to the next one of the set, and `Ctrl+Shift+↓` / `Ctrl+Shift+↑` go from group to group in the order of the bar: General, and each project followed by its sets.
- **Removing.** The `×` of the set removes it, without closing anything: its terminals go back to their project.
- **Ready for its agents.** Making a set, either way, turns «Agents» on if it was off: its agents have the browser and the other terminals from their next session. It also turns on «Agents and other terminals» of DuckBord if it was off, for your boards. A notice under the tabs says which agent got what. `agent_tools = false`, in `[sets]`, prevents it.
- When the app opens again, sets are still inside their project, with their terminals at work.

The terminals of a set start in the folder of their project and use the rules of its autopilot, like the others of the project.

**From earlier versions.** Up to 0.3A a set could put together terminals of several projects and of folders of their own. When the app opens, each terminal goes to its project. If two or more of the same set are left in a project, they stay together in a set with that name; if only one is left, it becomes one more terminal of the project. A folder chosen for a set becomes a project with its name. The ones that started in your user folder had no project and are not kept, like those of «General».

### Workspace

The window has three parts, and you decide how much each one takes:

- **The projects bar**, on the left. Drag its right edge to widen or narrow it. `Ctrl+Shift+B` hides it to leave the whole width to the terminals.
- **The terminal.**
- **A second terminal**, next to it, with the split view.

**Room for the text.** The terminal takes everything left under the banner: a margin of 4 px on the sides (2 px on top), a thin scrollbar of 8 px and the help line inside the bottom bar instead of on a row of its own. The scrollbar is the same as the one of the lists: it is there whenever the terminal has history, faint, and it stands out more with the mouse over the terminal and while you read the history. Dragging it goes through the history, and a click above or below it moves one screen. A full-screen program (an editor, a pager) has no history in the terminal: there it does not show. The bottom bar and the bar of missing tools write with the letter of the app, smaller (13 px with the default letter), and say less the narrower the window is: «Autopilot» becomes «Pilot» and then its icon, and «Missing 8 tools on this computer» becomes «Missing 8». With the default letter, a 960 × 600 window with the sidebar open has 84 columns and 28 rows.

**Split view.** `Ctrl+Shift+D` puts two terminals of the project side by side, and goes back to one. If there is only one, it opens another. The tab bar has no button for it: that room is for the tabs.

- Drag the line that separates them to share the space. Neither half goes below 20 %.
- A click on a half gives it the keyboard. A coloured line at the top marks which one has it.
- Choosing another tab puts it in the half that has the keyboard; the other half stays as it is.
- Closing one of the two leaves the whole window to the other.
- Each half has its own folder and branch bar, with its help line inside. Depending on how wide the half is, the buttons of the bar show their whole name, a short one or only their icon.
- The split view belongs to each project. The one in sight comes back when the app opens, and the sizes you choose are remembered.

The dividers also move with the keyboard: take the focus to one with `Tab` and use the left and right arrows.

### When the app opens again

The app comes back as you closed it: the same tabs, in the same order and in their groups (General, projects and sets), with the same tab in sight and the same split view.

- **Each terminal, in its folder:** the last one its shell announced, if it still exists.
- **The text of each shell:** up to 5000 lines, dimmed, with a line that marks where the previous session ends. The new shell starts below.
- **What was running does not run by itself.** The terminal says «It was running: npm run dev» and leaves the command written at the prompt: `Enter` runs it again. A Cinema Duck connection leaves its `ssh` written: `Enter` reconnects.
- **Each agent goes back to its conversation** (see below).
- **Each terminal starts when you go into its tab,** not when the app opens. Only the ones in sight start right away.
- **It is saved every 30 seconds and when the window closes.** If the computer goes off suddenly, at most the last 30 seconds are lost.

Processes do not come back: a server, an editor or an agent start again.

**AI agents.** When you go into its tab, the agent takes up its conversation again:

| Agent              | How it comes back                                                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code        | `claude --resume <id>`: the same conversation. The terminal opens Claude Code with its own `--session-id`; if you opened it yourself, it looks for its conversation in the files of Claude Code |
| Codex              | `codex resume --last`: the last conversation of its folder                                                                                                                                      |
| Gemini CLI         | `gemini --resume latest`                                                                                                                                                                        |
| OpenCode           | `opencode --continue`                                                                                                                                                                           |
| GitHub Copilot CLI | `copilot --resume`: it opens its list to choose                                                                                                                                                 |

- Two Claude Code in the same project each go back to their own.
- If there were several of the same agent in the same folder and the terminal does not know which is which, it opens the list of the agent instead of guessing: `claude --resume`, `codex resume`; in Gemini CLI, type `/resume`; in OpenCode, `/sessions`.
- A task half done comes back up to where the agent saved it: write «continue» to it. A permission it was asking for does not come back: it will ask again.

**The text may hold secrets** (a key a command printed). It is saved only on this computer, in the data folder, which is not synced. It is deleted when the terminal is closed with its ×, and this turns it off:

```toml
[session]
restore_screen = false
```

### While you type a command

**Suggestions.** The terminal remembers the commands you run. While you type, it shows in grey the most recent one that starts the same; `Tab` (or the right arrow) completes it. Where the shell draws its own suggestion (PowerShell, fish), `Tab` accepts it too. With nothing in grey, `Tab` is still the completion of the shell. If none starts that way, it suggests a common command (`gi` suggests `git`), only of programs you have installed.

**Help line.** In the bar under the terminal, next to the folder, a line talks about the command you type:

- What it does: `git commit` «Saves the prepared changes in the history».
- Whether it belongs to another system and does not exist here: `cls` on Linux suggests `clear`; `ipconfig` suggests `ip addr`.
- Whether it works differently here: `ls -la` in PowerShell suggests `ls -Force`; `export PORT=3000` suggests `$env:PORT = "3000"`.
- Whether it looks like a typo: `gti` suggests `git`.
- Whether it is easy to regret: `rm -rf`, `git push --force`, `git reset --hard` and the like show a warning. The warning does not stop the command from running.
- Whether the program is not installed.

When it suggests a change, `Ctrl+.` or the «Change» button apply it, and you go on typing where you were. At the first prompt of each terminal the line shows a tip.

The help comes from a local list of common commands and from the programs installed on the computer. It uses neither the internet nor AI, and nothing you type leaves the app. It only looks at the first command of the line.

**Select as in a chat.** Select part of the command and press `Delete` or `Backspace` to delete it, or type over it to replace it:

- With the keyboard: hold `Shift` and move with the arrows; with `Ctrl+Shift`, by words. It also works in long commands that take several rows.
- With the mouse: drag over the text of the command.

In the message you write to Claude Code you select the same way: `Shift` and the arrows (with `Ctrl`, by words), or the mouse, dragging with `Shift` or without it. Claude Code has no selection that can be deleted: the terminal takes its cursor with the arrows over the selection, counts the characters and deletes exactly those. If the cursor does not go where it should, it deletes nothing.

All this works in PowerShell, cmd, Git Bash, bash, zsh, fish and WSL (when the shell of the distribution is bash). It only acts while you type a command, or a message to Claude Code to select: inside another program (an editor, another AI agent) all keys go to the program unchanged.

- PowerShell and fish already draw their own suggestion after the cursor. Where they show it, the terminal does not paint its own on top.
- In fish, the terminal draws that suggestion dimmed to tell it apart from what you type.
- In zsh, the terminal reads a startup file of its own, kept in its data folder, which then loads yours. Your zsh files are not touched.
- In WSL, the help does not know which programs there are inside Linux: it warns of neither typos nor programs not installed.

If you prefer to select the command with `Ctrl` and the arrows, as before, change it in the settings. Then `Ctrl+←` and `Ctrl+→` no longer jump by words while you type a command. In Claude Code you always select with `Shift`.

```toml
[input]
select_with = "ctrl"
```

**What is saved.** Commands are saved in a text file you can read, edit or delete:

| System  | Path                                                      |
| ------- | --------------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\terminal\data\history.txt`                |
| Linux   | `~/.local/share/terminal/data/history.txt`                |
| macOS   | `~/Library/Application Support/terminal/data/history.txt` |

- Commands that seem to carry a credential (they hold `password`, `token`, `secret`, `apikey` and the like) are not saved.
- A command that starts with a space is not saved. Use it when you do not want to leave a trace.
- What you type inside a program is not saved, nor the passwords a program asks you for: the terminal reads the command from the screen, and a password does not show.
- To forget them all, delete that file (or empty it): the terminal starts from scratch.
- `history_size = 0` in `[input]` turns remembering off; `suggestions = false` hides the suggestions; `hints = false` takes the help line away.

The credentials filter lowers the risk, it does not remove it: a secret written in another way would be saved.

### While a command works

A command that takes a while leaves the screen still, and a still screen looks hung. If a command is still at work after a second, the help line shows a duck with a top hat swimming over waves, a word of what it does (`Paddling`, `Splashing`, `Diving`…) and the time gone by:

```
🦆 Paddling… 1 min 05 s · Ctrl+C stops it
```

- **When it starts.** When you press `Enter` at the prompt with a command written. Commands that finish before a second do not show it: it would only blink.
- **When it ends.** When the shell shows its prompt again, which is the sign that the command finished (the prompt marks, see [Architecture](#prompt-marks)). Also with `Ctrl+C`.
- **When it does not show.** With programs that talk to you instead of working alone: editors and pagers (`vim`, `nano`, `less`, `man`, `top`), AI agents (`claude`, `codex`, `gemini`, `opencode`, `copilot`, `aider`), remote connections (`ssh`, `telnet`), consoles opened without arguments (`python`, `node`, `pwsh`, `psql`…) and containers with a terminal (`docker run -it`). Nor with programs that take the whole screen.
- **If you type in the program** (answering a question, a password), the duck goes away until the next command: the program is talking to you.
- **Colours.** Those of the duck of the banner, taken from the template in use; the water uses the cyan of the template.
- **Movement.** One frame every 140 ms. If the system asks to reduce motion, it swims at a third of that speed: it keeps moving because its job is to show that something is going on.
- It lives in the bar under the terminal, in the place of the help line, and shows also with `hints = false`.

A program that waits for your answer before you have typed anything (a `Read-Host` question, for example) looks the same as one that works: the duck keeps swimming until you type.

**While something installs**, the duck works as an engineer: with an orange hard hat, it hits with a spanner that throws sparks, and the line says `Installing`, `Screwing`, `Tightening nuts` or `Fitting parts`.

- It shows with the package managers when they install or update: `winget install`, `npm install`, `pip install`, `cargo install`, `sudo apt-get install`, `pacman -S`, `brew install`, `Install-Module`, `wsl --install` and more. Also with an install script that is downloaded and passed to a shell (`curl … install.sh | sh`).
- It also shows in the tabs that «Install» of the tools bar and of the agents menu open, from the first second.
- The other commands of those programs (`npm run build`, `pip list`, `winget search`) keep the swimming duck.

**On the tabs and in the sidebar.** A small duck, with the same colours, says on the tab and on the row of the sidebar what each terminal does, even if you are not looking at it. Its name, for screen readers, says what it does and since when. It does one of these things:

- **It swims** while the terminal works, or **works as an engineer** if what it does is installing something.
  - Commands: the same as the duck of the bottom bar, after a second.
  - AI agents: while they think or use their tools. Claude Code says it with its line of work, over its prompt: a verb ending in «…» and the time («✻ Fiddle-faddling… (54m 15s · ↓ 93.6k tokens)»); up to 2.1.346 it also said «esc to interrupt» at the bottom. Codex shows «esc to interrupt» at the bottom and Gemini CLI «esc to cancel». With the detailed transcript of Claude Code open (`ctrl+o`), its last line says «working · Showing detailed transcript» while it works.
- **It looks at a yellow «?»**, which blinks, and flaps while an agent waits for your answer to go on: a permission, approving its plan or a question with options («enter to select · esc to cancel» in Claude Code). It shows even if you are looking at that terminal. If you are not looking at it, the yellow number shows too, next to it.
- **It celebrates** when an agent finishes its work and you have not seen it yet: it jumps over the water with its beak open and its wings up, among yellow, cyan and red sparkles. It goes with the «:D» (see «When an agent finishes») and leaves with it; meanwhile it does not fall asleep.
- **It stays under a storm cloud** when a command or the work of an agent ends in an error and you have not seen it yet: wet, with its eye red and sunk in the water, while the cloud rains on it and now and then lightning strikes. It goes with the «:(» (see «When something fails») and leaves with it.
- **It looks for the connection** when there is no internet: it looks ahead, back and up while the bars of the signal, over its beak, try to fill up (never all four) and go out.
  - It shows in the terminals with an agent, whether it works, waits for your message or has finished, and in those that do nothing. A command at work keeps its duck, as it may not need the network, and an agent that asks you something keeps looking at its «?».
  - Windows says it, by the check it already runs for its network icon: the app asks it every 3 seconds, sending nothing to the network. It counts as lost after two answers in a row without internet, because while it changes networks Windows says «no internet» for a moment. On other systems, the web view says it: it only knows whether there is a network.
  - An agent that was working still counts as busy for the other terminals.
- **It gets bored** when the shell waits at its prompt, with no agent, and nothing has happened for 10 seconds: it half closes its eye, lets out a «...» that comes one dot at a time, yawns with its beak open and blinks.
- **It sleeps**, with its eye closed and a rising «z», when nothing is at work and nothing has happened for a while: 5 minutes in a shell with no agent (after getting bored) and a minute for an agent that waits for your next message, which does not get bored: it is waiting.
  - Nothing at work: the shell waits for a command at its prompt (the prompt marks are needed) or the agent waits for your next message. An open editor or console is something at work.
  - The time counts from the last thing that happened: a key, a line of the shell, a change on the screen of the agent or the agent finishing.
  - An agent whose screen keeps changing does not fall asleep, even if the bottom does not say it works: for example, with another notice on that line. Its counter and its animation change, and at rest its screen stays still.
  - What you type or paste wakes it up. Changing tab or moving the mouse does not.

If the group is folded, its header shows a single duck: the one that asks if some terminal asks; if not, the one that looks for the connection; if not, the one that swims; if not, the one under the storm; if not, the one that celebrates; it gets bored only when none works, asks or has just finished, and it sleeps only when none is bored. Ducks that do the same move at the same time, and a clock only runs while some is in sight. If the system asks for less motion, they go slower, but they move.

### Where you are

Under each terminal there is a bar. On the left it says where you are; on the right, what you can do from there:

- **The folder** the shell is in. Your home folder is written `~`. If the path does not fit, it is cut from the start; with the mouse over it, it shows whole.
- **The Git branch**, when the folder is inside a repository. If there is no branch (you are on a loose commit), it shows the start of the commit.
- **File explorer**: opens that folder in the explorer of the system.
- **Cinema Duck**, greyed: it is paused (see below).

The bar follows the shell: it updates after each command (`cd`, `git switch`...) and when you come back to the window. It works in PowerShell, cmd, Git Bash, bash, zsh and fish.

With Claude Code, the bar and the explorer follow the folder it works in now, also if it went into a subfolder: they read it from the conversation it keeps. With another agent or another program (an editor), they show the last folder the shell announced, where it started. In a terminal of a project, that is the folder of the project, never your user folder.

- The branch is read from the files of the repository. Git does not need to be installed and nothing runs.
- In WSL the bar shows the Linux folder, without a branch, and the explorer button is turned off: that folder is inside Linux.
- In PowerShell, if you go into the registry (`cd HKLM:`), the bar keeps showing the last folder of files.
- Folders shared by another computer (`\\server\folder`) are not shown. Looking at them would send your credentials to that computer without you asking.

### Cinema Duck

**Paused.** Cinema Duck is to become an app of its own. For now its button shows greyed, `Ctrl+Shift+R` does nothing and the app does not read your SSH settings. Meanwhile, type `ssh` and the computer in the terminal. What follows is how it works when it is on.

«Cinema Duck», in the bar under the terminal (its icon is the screen of a cinema), opens a terminal on another computer over SSH: a server, another machine of your network, a Raspberry Pi.

- The menu lists the computers you already have in your SSH settings (`~/.ssh/config`), by their name.
- «Another computer…» asks for the computer by hand, as `user@computer` or just `computer`. `Enter` connects, `Esc` cancels.
- The connection opens in a new tab of your shell, which runs `ssh` in sight. When the connection closes, the shell is still there.

The connection always goes out from your computer to the other, with the `ssh` program of the system. The terminal accepts no connections from outside and opens no port: nobody can control your computer through it.

- Only the names of the computers are read from your SSH settings, never the keys. `Include` lines are not followed.
- The name of the computer only accepts letters, numbers, dots, hyphens and underscores. So a text pasted by mistake cannot slip in another command or an `ssh` option.
- For a different port or other options, save the computer in `~/.ssh/config` or type the `ssh` command yourself.
- In the remote tab, the bar keeps showing the folder of your computer: the shell on the other side does not announce its own.

### Linux commands

On Linux, the terminal first opens your login shell. The help while typing works in bash, zsh and fish.

On Windows there are three ways to use Linux commands:

- **In PowerShell and cmd.** If you have Git for Windows, its Unix tools (`grep`, `ls`, `cat`, `touch`, `sed`, `awk`, `head`, `tail`, `which` and more) work there too. Their folder is added at the end of the PATH of each tab: it replaces no Windows program and the PATH of the system does not change. It is turned off with `linux_commands = false` in the settings.
- **In Git Bash.** A complete bash with those same tools.
- **In WSL.** A real Linux distribution, with `apt`, `sudo` and everything else.

In PowerShell, `ls`, `cat`, `rm`, `cp` and `mv` are names of PowerShell's own commands and do not accept the Linux options. The help line warns and suggests the PowerShell way.

### Missing tools

The terminal knows 14 common tools. The ones missing on your computer show in a bar under the tabs, with the letter of the app:

- **The basics:** Git, Node.js, Python, Docker and GitHub CLI.
- **Languages:** Rust, Go, Java (JDK) and .NET SDK.
- **Shell and utilities:** PowerShell 7 and WSL (on Windows), ripgrep, fzf and jq.

First it suggests the ones that serve you now:

- **The ones your project asks for**, the one of the terminal in use, by the names of its files:
  - `package.json` asks for Node.js and `Cargo.toml`, Rust;
  - `pyproject.toml` or `requirements.txt` ask for Python, and `go.mod`, Go;
  - `pom.xml` or `build.gradle` ask for Java, and a `.csproj` or a `.sln`, .NET;
  - a `Dockerfile` or a `compose.yaml` ask for Docker, and a repository, Git.
  - Inside a repository the folders above count too, up to its root, without going past your home folder. Only file names are read, never their content.
- **The ones the AI agents need:** Node.js, because they install with npm, and on Windows Git, which Claude Code needs.

«See all» opens the list of everything missing, by groups, with what each tool does. «Not now» stops suggesting the recommended ones until you close the terminal. «Do not show again» hides the full list and what the agents ask for forever; what a project asks for is still suggested.

When you type a command of a missing tool (`cargo`, `python`, `rg`…), the help line says so and offers to install it: `Ctrl+.` or «Install».

Nothing installs without a click:

- «Install» opens a tab that runs the command of the package manager of the system: winget on Windows; apt, dnf, pacman or Homebrew on Linux. You see each step, and the exact command shows with the mouse over the button.
- Without a known manager, the bar gives the download page.
- When that tab closes, or when you come back to the window, the terminal checks again what is installed.

WSL counts as installed when it has a Linux distribution. Python does not count if there is only the shortcut to the Microsoft Store that Windows brings.

### Links and paths

What a program prints and can be opened is underlined with the mouse over it, with the hand pointer. A click opens it, as on a web page (`Ctrl+click` works too), depending on what it is:

- **A web address** (`https://...`) opens in your browser.
- **A folder** opens in the file explorer.
- **A file** shows selected inside its folder, in the file explorer.

Full paths are recognised (`C:\Users\ana\notes.txt`, `/etc/hosts`), from your home folder (`~/web`), relative to the folder you are in (`src/app.ts`, `README.md`) and `file://` addresses. A path with spaces is recognised if it goes between quotes. The line number compilers add (`src/app.ts:12:5`) is ignored.

- Only what exists on your computer is underlined. A word that looks like a path and is not one does not become a link.
- With the mouse over the path of a picture (PNG, JPG, WebP or GIF), the real picture shows next to the pointer.
- A file never runs or opens with its program: it is only shown in the explorer. What a program prints is not to be trusted, and opening an executable that way would start it.
- Paths of another computer (`\\server\folder`) do not open.
- Dragging over a link selects its text without opening it, and a double click selects a word without opening it.
- Programs that mark their links (OSC 8), such as Claude Code, open them with a click even if they take several rows. The terminal announces that it shows them with the variable `FORCE_HYPERLINK=1` in each shell; if you already have it defined, your value is respected.
- An unmarked path that does not fit in a row and goes on in the next one is not recognised.
- In WSL paths are Linux ones and cannot be shown from here.

### Pasting files and pictures

A terminal only receives text, so a file comes in as its path. It is what programs expect, and most AI agents attach the picture whose path they receive.

- **Files copied** in the explorer: `Ctrl+V` writes their paths, separated by spaces.
- **A picture** of the clipboard (a screenshot, a picture copied from a web page): `Ctrl+V` saves it as a PNG file and writes the path of that file.
- **A screenshot** (`Windows+Shift+S`): the snipping tool leaves on the clipboard the picture and, besides, a file of its own in a hidden folder Windows empties by itself and the agents cannot read. The terminal treats it as a picture: it saves it as `Screen Shot 1.png`, `Screen Shot 2.png`… in the folder of pasted pictures, and an agent receives it directly, like any picture.
- **A picture in an AI agent:** if an agent that reads pictures from the clipboard is open in the terminal, `Ctrl+V` passes it directly and the agent attaches it as a picture (`[Image #1]` in Claude Code, `[Image 1]` in OpenCode). The terminal sends it the key with which that agent pastes pictures and the agent reads the clipboard by itself:

  | Agent       | Key it receives                                                   | Checked              |
  | ----------- | ----------------------------------------------------------------- | -------------------- |
  | Claude Code | `Alt+V` on Windows (also inside WSL), `Ctrl+V` on Linux and macOS | In its code and live |
  | OpenCode    | `Ctrl+V`                                                          | In its code and live |
  | Codex       | `Ctrl+V`                                                          | By its documentation |
  | Gemini CLI  | `Ctrl+V`                                                          | By its documentation |

  A path would not be enough: an agent does not read files outside the folders it is allowed (in Claude Code, for example, with `blockReadsOutsideWorkingDirectories`), and the picture saved by the terminal is outside your project. The terminal knows which agent is open by the command you launched (from the menu or typed at the prompt), until the prompt of the shell comes back. With any other program, the picture comes in as a path.

- **Thumbnail:** when you paste or drop a picture, a card over the terminal shows the real picture, with its name and where it went (attached to an agent or pasted as a path). It goes on its own after 5 seconds, sliding away, or sooner with its × button or with the next command. While the pointer is on it, it waits.
- **Several pictures:** they pile up like cards, the last one in front, up to 5. Under the pointer they open in a column; each one closes with its ×, and «Close all» takes them away at once.
- **Drag and drop** of files on the window does the same, in the terminal you have open.
- **Text**: it pastes as always.

Any kind of file works (pictures, PDF, documents, spreadsheets, code, archives), except videos, which are skipped with a notice in the bottom bar.

- Each path is written as the shell of that terminal reads it. If it has spaces or other special characters it goes between quotes, so the name of a file never runs as a command. In WSL, `C:\folder` is written `/mnt/c/folder`.
- Nothing runs on pasting: the path is left written and you decide what to do with it.
- If the clipboard has both text and a picture (it happens when copying cells of a spreadsheet), the text is pasted.
- Pasted pictures are saved on your computer and deleted by themselves after 7 days:

| System  | Folder                                               |
| ------- | ---------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\terminal\data\pasted`                |
| Linux   | `~/.local/share/terminal/data/pasted`                |
| macOS   | `~/Library/Application Support/terminal/data/pasted` |

### AI agents

The `+` of the tab bar, and the `+` of each project in the sidebar, open the new tab menu to choose what it will be, with three groups: shells, installed agents and agents that can be installed. An agent opens in a normal tab of the default shell: when you leave the agent, the shell is still there.

**Claude Code, in its classic view.** Claude Code has two views. The full-screen one, which it chooses by default since May 2026, draws the conversation on a separate screen: the terminal keeps no history and its bar cannot go through it. In Terminal_Duck, Claude Code opens its classic view, and the conversation stays in the history of the terminal: the bar goes through it, and selection, links and notices work on it.

- It loses what the other view gives: drawing without flicker and the mouse inside Claude Code.
- No gap under its box. In this view, when what is under the box gets shorter (the `/` menu closes, you answer a question, the task list goes away), Claude Code deletes those rows and nothing comes down to take them. While an agent runs, Terminal_Duck leaves those empty rows under the screen and shows above what came before in the history: the box stays at the bottom. New output takes the view to the end, and if you go up with the wheel, the view does not move until you go back down. The same goes for Gemini CLI, Codex and the other agents.
- If you choose the view with `CLAUDE_CODE_NO_FLICKER` or `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN` in your environment, yours wins.
- It applies to the terminals opened after the change. This lets Claude Code choose:

```toml
[claude_code]
classic_view = false
```

To add an agent or tool the terminal does not know, edit the settings file:

```toml
[[agents]]
name = "Aider"
command = "aider"
```

#### Lines an agent hides

Claude Code folds what is long so it fits on the screen. Those marks open with a click, and the help line explains how to see them:

- **«… +70 lines»** or **«(ctrl+o to expand)»**, under something it already did: a click, or `Ctrl+O`, shows everything folded, and `Ctrl+O` again goes back to the conversation. The terminal uses `Ctrl+O` for nothing: it always reaches Claude.
- **«↑ 66 more lines»**, under a change it asks permission to make (a long file, for example): the rest of the change is above. A click, or `Page Up`, shows it in Claude's own view, and `Ctrl+End` goes back to the question. While you look up, the question keeps waiting: it does not count as answered nor squeak again.
- **`Ctrl+Shift+L`** does the same from the keyboard: if the agent asks, it shows the rest of the change; if not, everything folded. Without Claude Code in front, the combination reaches the program.
- **«✂ N lines hidden»**, in earlier versions of Claude Code: the preview is cut to the rows that fit in the window. More rows show more lines: `F11` (full screen) or `Ctrl -` (smaller letter).

What you see is Claude's, whole and just as it will do it: the terminal only presses its keys for you and answers nothing.

### When an agent asks you something

An AI agent stops until you answer in three cases: when it asks for permission (to edit a file, to run a command), when its plan waits for your approval and when it asks you a question with options. The terminal tells you the same way about all three:

- A rubber duck squeaks: three short, clear squeaks, once per question, that you hear even with music on. It does not squeak if you are looking at that terminal: its tab is in sight and the window is the one you use.
- A yellow number shows on the tab of the agent, on its project of the sidebar and in the title of the window. On the taskbar, over the icon, a bright yellow ball with the number shows, like the duck. If the window is not the one you use, its taskbar button lights up.
- If the window is not the one you use (covered, minimised or on another screen), the system shows a notice with what the agent asks for: «Claude Code waits for your permission: edit styles/site.css», «Claude Code waits for you to approve its plan» or «Claude Code asks you something», with its question. On Windows, if the notices of the system are off, it does not show, and the rest stays the same.
- It also tells you with the window in the background: the terminal asks WebView2 not to slow down its clocks when the window is covered or minimised.
- Whether the window is the one you use is said by Windows, each time: in front of the others and not minimised. WebView2 is no good for that, because it keeps believing it has the focus after the window is minimised from the taskbar. So it tells you the same in the first hour as in the tenth, whatever the agent asks for.
- Each squeak opens its own audio and closes it when done. An audio open all session long can go mute without saying so, for example if the system changes speakers.
- The number goes away when you answer, or as soon as you go into the tab of the agent even if you have not answered yet. It also goes away with a click or a key in it: when coming back from minimised, Windows does not always say that the window has the focus. A new question shows it again. If it arrives while you look at that terminal, it is not counted.

**When an agent finishes.** If an agent worked at least 2 seconds and is left waiting for your next message, the terminal tells you the same way as with a question, with the same duck, but shows «:D» instead of the number: so you know it asks for nothing, that it is done.

- The «:D» shows on its tab, on its row and its project of the sidebar, in the title of the window and, on Windows, over the icon of the taskbar. With the window covered, the system tells you: «Claude Code finished».
- It waits 1.5 s before telling you, in case the agent was only between two steps. It does not tell you if you are looking at that terminal.
- A question goes first: while an agent waits for your answer, its number shows and not the «:D».
- It goes away like the number: when you go into its tab, with a click or a key in it, or when the agent works again.
- `done = false` in `[notifications]` turns it off; questions keep telling you.

**When something fails.** If a command that took more than a second ends with an error code (`npm run build`, `cargo test`…) or the work of an agent ends in an error of the API, the terminal tells you the same way, with the same duck, but shows a red «:(» instead of the number, and its duck stays under a storm cloud.

- Commands: the shell says with which code each one ended (see «Prompt marks»). A command you stop with `Ctrl+C` does not count. cmd does not say how its commands end, so in cmd it does not tell you.
- Agents: Claude Code, when its last message, over its prompt, says «⎿ API Error…». An error further up, followed by a message that went well, is over.
- The «:(» shows on its tab and on its row and its project of the sidebar, and the taskbar flashes. With the window covered, the system tells you: «npm run build» failed, or «Claude Code ended in an error».
- It does not tell you if you are looking at that terminal: you already see it fail. It goes away like the «:D», or when that terminal works again.
- `failed = false` in `[notifications]` turns it off.

```toml
[notifications]
sound = true      # the duck
volume = 0.5      # from 0 to 1
badge = true      # the numbers, the «:D» and the «:(»
system = true     # the notice of the system
done = true       # also tell when an agent finishes
failed = true     # and when a command or an agent ends in an error
```

The terminal recognises the question by reading the end of the screen of the agent, because none tells in another way: neither bell nor notification. It reads it when the agent stops writing, and at most after 0.6 s even if it does not stop (an animation while it works). When you come back to its tab or to the window, it reads it again.

- **Claude Code** is recognised whole.
  - Its permissions: what it asks for, which file or command, and with which keys you answer.
  - Its plan: «Would you like to proceed?» in plan mode.
  - Any question with options: a marked answer («❯ 1.») and at the bottom the key to leave it («esc to cancel», «Esc to exit»). Its own menus, the ones you open (`/model`), say «enter to save» and do not count.
- **Codex, Gemini CLI, OpenCode and GitHub Copilot CLI** are recognised by the words of their request for permission.
- The agent is also recognised if you open it with a command pasted together with its Enter.

### Side panel: code, browser and DuckBord

The button at the right end of the tab bar, or `Ctrl+Shift+K`, opens a panel to the right of the terminals. Its edge drags, and it never takes more than half the window. It has three tabs: «Code», «Browser» (on Windows) and [«DuckBord»](#duckbord-your-boards-in-the-terminal).

**Code.** It shows the files that change in the folder of the terminal in use, the last one on top, and the chosen one as in a code editor: on a dark grey made from the colours of the look, with the usual monospaced letter (Consolas on Windows), the colours of its language (TypeScript, JavaScript, Rust, Python, Go, Java, C, C#, PHP, CSS, JSON, TOML, YAML, SQL, shell, HTML and Markdown, among others, with the palette of the look), the line numbers kept still while the code scrolls sideways and a bar by them at the lines that changed. At the top it tells the language and the lines, and has «Go to change», «Wrap» long lines (remembered) and «Copy» the file. It follows the last change until you choose a file. It skips `.git`, `node_modules`, `target`, `dist`, `build` and the other build folders, and does not show files of more than 512 KB nor those that are not text.

**Browser.** A row gathers «Background», the tabs of the browser of the panel and a `+`, which opens a new tab: type an address, or what you want to search (DuckDuckGo). It uses the engine of Edge (WebView2) inside the window, with a separate profile: without your accounts, cookies or passwords, and it empties when the app closes. It only opens `http` and `https` pages, downloads no files, and what a page would open in a new window opens as another tab of the panel.

**Browser for agents.** Codex brings its own browser; the other terminal agents do not. With «Agents» on, in «Settings › Extensions» of the sidebar (at the top, in «For your agents»), the terminal adds the browser as an MCP server (`terminal-duck-browser`) to Claude Code (with `claude mcp add --scope user`), Gemini CLI (`~/.gemini/settings.json`), OpenCode (`~/.config/opencode/opencode.json`) and GitHub Copilot CLI (`~/.copilot/mcp-config.json`), only to the installed ones. They use it from their next session. When it is turned off, it is taken out of each one; the rest of those files does not change, and one with comments is not touched: the panel says so.

When an agent opens a page, the panel opens on that tab, marked with the colour of the agent, and a line says what it does («Claude Code uses the browser · Clicks «Search»»). Its pointer, an arrow with its colour and its name, moves to each place where it clicks or types. «Stop» takes the tab away from it: what it tries afterwards in the browser is rejected, until you press «Let it go on».

| Tool                 | What it does                                                     |
| -------------------- | ---------------------------------------------------------------- |
| `browser_open`       | Opens a page in a new tab and reads it                           |
| `browser_navigate`   | Takes its tab to another address                                 |
| `browser_snapshot`   | Reads the page: title, text and what can be pressed or filled in |
| `browser_click`      | Clicks on an element of the reading (`e1`, `e2`…)                |
| `browser_type`       | Types in a field, and presses `Enter` if asked                   |
| `browser_press_key`  | Presses a key                                                    |
| `browser_scroll`     | Goes down or up the page                                         |
| `browser_screenshot` | A picture of what shows                                          |
| `browser_back`       | The previous page                                                |
| `browser_wait`       | Waits for the page, up to 10 seconds                             |

**Background: BrowserSkynnet.** [BrowserSkynnet](https://github.com/DevKAlpha/BrowserSkynnet_MCP) is a separate program: a browser without a window in which the agents work without moving your mouse, with a profile of its own that keeps the sessions you sign in to in it. If it is installed, «Agents» also adds it to the five agents as an MCP server (`browser-skynnet`). Terminal_Duck neither installs nor starts it: the agent that uses it starts it. While it works, «Background» shows each tab it opened, with its colour, what it does and its pointer, and you can stop it.

**Out of the box.** «Agents» comes on: the first time you open the app, it turns it on if you never touched that switch, and a notice says which agent got what. If you turn it off, it does not come back on. It does the same with «Agents and other terminals» of DuckBord.

The browser works only on Windows for now; on Linux the panel shows the code and DuckBord.

### Terminals that work together

With «Agents» on, the five known agents, Codex included, get a second MCP server, `terminal-duck`, with which they work with the other terminals of the window, whatever their set, their project or their agent. Claude Code gets it with `claude mcp add --scope user`, Codex with `codex mcp add`, and the others in the same file as the browser.

| Tool                                  | What it does                                                                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `terminals_list`                      | Every terminal: id, name, project, set, folder, agent and state (`working`, `asking`, `free`, `shell`). Its own carries `you` |
| `terminal_send {to, text}`            | A message for the agent of another terminal                                                                                   |
| `terminal_read {id, lines}`           | The last lines another terminal shows: 60 if not said, 400 at most                                                            |
| `terminal_open {task, agent?, name?}` | Opens a terminal in its project and its set, with an installed agent (its own if not said) and a task                         |

- **Delivery.** A message is typed in the box of the other agent as a paste, followed by `Enter`, when that agent is free: not while it works or asks you something, not if you typed in that terminal in the last 3 seconds and, in Claude Code, only with its box empty. Until then it waits in its queue, which keeps 20 at most. It starts with «Message from terminal 3 («API», set «Backend»), by Terminal_Duck:» and ends saying how to answer. It works the same with any agent, because it is what you would type.
- **A new terminal.** `terminal_open` opens it without changing what you see, with the command of the installed agent, never with one from the request. It starts in the folder of the terminal that asks for it. Its task reaches it as its first message as soon as the agent is ready.
- **The messenger duck.** With each message, a duck carrying a letter flies from the tab that sends it to the one that gets it, or between their cards in the sidebar if the tabs are not in sight. While two terminals work together (a message in the last 10 minutes and one of the two working), their tabs show two ducks in the colour of the partner and a line joins their cards in the sidebar. With less movement asked by the system, the duck does not fly.
- **Stopping.** Pressing the two ducks of a tab stops the messages between those two terminals, and drops the ones waiting; another press lets them through.
- **Limits.** A terminal sends 20 messages a minute at most, to stop two agents that answer each other without end. A message goes without control characters and with 4000 characters at most. Nothing is ever typed into a shell without an agent, nor into the terminal itself.

It works only on Windows for now, through the same pipe as the browser for agents.

### Extensions: what you installed from third parties

«Extensions», in «Settings» of the sidebar, gathers what you added from third parties, read from the files where each program keeps it:

- **MCP servers** of Claude Code (`~/.claude.json` and `.mcp.json` of the project), Codex (`~/.codex/config.toml`), Gemini CLI (`~/.gemini/settings.json`), OpenCode (`~/.config/opencode/opencode.json`) and GitHub Copilot CLI (`~/.copilot/mcp-config.json`), also the ones their plugins and extensions bring.
- **Plugins, skills, commands and hooks:** the plugins of Claude Code and their catalogues, the skills (`SKILL.md`) of Claude Code, Codex and Gemini CLI, the commands you call with `/` (`.claude/commands` of Claude Code and its plugins, `.gemini/commands` of Gemini CLI and its extensions, `.opencode/commands` of OpenCode, in your home folder and in the project), the hooks (commands the agent runs by itself), the extensions of Gemini CLI and the plugins of OpenCode. Each skill and each command you can call says how: «Used with `/deploy`».
- **In Terminal_Duck:** the agents you added to the menu (`[[agents]]`), the programs the app found and where they are, the background picture and the rules files of the autopilot.
- **Libraries of the project** of the terminal in use: `package.json` with `package-lock.json`, `Cargo.toml` with `Cargo.lock`, `composer.json` with `composer.lock`, `requirements.txt`, `pyproject.toml` with `uv.lock` or `poetry.lock`, and `go.mod`, in the folder of the project and in its direct subfolders.

Each element says which agent it belongs to, who it applies to (all your projects, the project, or only you in that project) and what deserves a look:

| Level | Examples                                                                                                                                                                                                                                                                                                                                                              |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Risk  | A key written in the file; a command that downloads a script and runs it; a program that runs from a temporary or downloads folder; a known high or critical vulnerability                                                                                                                                                                                            |
| Check | A package downloaded without a fixed version (`npx -y package`); a program that is not on the computer; unencrypted `http` with another computer; a server the project declares, which comes with the repository; a hook or a skill that runs commands without asking; Git libraries, without a version or without a lock file; packages that run code when installed |
| Note  | Turned off; published by a third party; from a folder of this computer; scripts a skill brings                                                                                                                                                                                                                                                                        |

«Only what asks for attention» leaves in sight what has a risk or something to check. «Show file» opens the folder of the file that declares it, with it selected; it never runs it.

**Trying an MCP server.** «Try» asks for confirmation and shows the command that will run or the address it will connect to. Then it starts the server as its agent would, greets it and asks it for its list of tools. It stops it, with everything it started, as soon as it answers or after 45 seconds. It says whether it works and with which tools, whether it asks to sign in, or whether it closed, with the last thing it wrote (keys hidden). The variables of the file (`${GITHUB_TOKEN}`, `{env:TOKEN}`) are filled with those of the environment of the app.

**Searching vulnerabilities.** It sends to [OSV.dev](https://osv.dev), the open database of vulnerabilities that gathers those of GitHub, RustSec, PyPI and others, the name, the ecosystem and the version of each package with an exact version. Those are the ones of the lock files and the ones an MCP server downloads with a fixed version. Nothing else. Each vulnerability shows its severity, what it is about and in which version it is fixed, with a link to its page.

It only reads and warns: it never changes the settings of an agent nor uninstalls anything. Keys do not reach the window. They stay in the native process, and what is shown of a command or an address carries the keys hidden (`•••`).

### DuckBord: your boards in the terminal

The «DuckBord» tab of the side panel shows the boards of [DuckBord](https://github.com/DevKAlpha/DuckBord) and puts them at hand for the agents. DuckBord does not have to be open: it starts without a window and closes by itself.

- **Board.** The whole of DuckBord inside the panel (on Windows): you move cards, open them and edit them as in its window, with the same boards. What you change in one place shows in the other, and what an agent changes shows at once. To see more columns, widen the panel from its edge.
- **List.** Only the cards, by columns. The boards of the web always look like this, and all of them on Linux and macOS.
- **Connected from the start.** If you already used your boards here, DuckBord starts without a window when the terminal opens. It also connects when its tab shows, if it closed because nobody used it. The panel goes back to the tab and the board you left; in a project, to its own. If you close DuckBord while you look at it here, it does not open again until you press «Connect». The boards of the web do not connect by themselves: they would open your browser.
- **The board of the project.** Pick it at the top. The agents that work in that folder use that board if you name no other, also outside Terminal_Duck.
- **Open DuckBord in Desktop or Web.** Opens the app or its page in your browser, at the board of the project. If the project has none, at the main screen.
- **Link by GitHub.** If a board of DuckBord is linked to a GitHub Project with the repository of the folder, the project is linked to it. If more than one is equally valid, you pick. With «Not linked» it does not link again by itself.
- **Work.** On a card of the list, opens a terminal of the project with your agent and that card typed. It runs when you press `Enter`. Inside a card of the board, «Open in Terminal_Duck» does the same.
- **Commands for the agents.** They know them when they connect. Ask for them in your own words or, in Claude Code, type `/` and look for `duckbord`:

  | Command                | To ask for it                            | What it does                                                   |
  | ---------------------- | ---------------------------------------- | -------------------------------------------------------------- |
  | `next`                 | «What is next?»                          | What is in progress, what is late and what is worth taking     |
  | `start-card [n]`       | «Start card 12»                          | Reads it, puts it in progress and works on it                  |
  | `progress [note]`      | «Note the progress»                      | Ticks the subtasks done and comments                           |
  | `finish-card [n]`      | «Finish the card»                        | Checks that it is complete, comments and moves it to review    |
  | `new-card <text>`      | «Create a card for…»                     | Writes it complete, if there is not one like it                |
  | `plan-to-cards <text>` | «Turn this plan into cards»              | Shows you the list and creates them when you accept            |
  | `find-todos`           | «Find the TODOs without a card»          | Shows you the list and creates the ones you pick               |
  | `sync-board`           | «Bring the board up to date»             | Compares it with the last commits and proposes the changes     |
  | `handoff [n]`          | «Leave the card ready for another agent» | Writes in it what was done, what is missing and where to go on |

  Also `plan-sprint`, `triage`, `network-change` and `week-summary`.

- **Keep the board up to date.** A switch of each project, off at first. On, the agents that work in that folder put the card of their task in progress and, when they finish, tick its subtasks, leave a comment and move it to review, without you asking. They do not create cards without asking you, nor touch the others. It counts from the next session of the agent. Your agent will keep asking you for permission to change cards, unless you allow it in the agent or in your autopilot rules (`duckbord: cards_edit`).
- **Agents and other terminals.** It comes on: the first time, the app turns it on if you never touched it. On, it adds the MCP server `duckbord` to the installed agents (Claude Code, Codex, Gemini CLI, OpenCode and GitHub Copilot CLI), the command `duckbord` to every terminal and the button «Open in Terminal_Duck» to the cards of DuckBord (on Windows). Off, it takes them away. Turn it off before uninstalling Terminal_Duck: the uninstaller does not touch the files of the agents.
- **Also the boards of the web.** The ones DuckBord keeps in your browser are others. When you turn it on, DuckBord opens in the browser and asks you for permission there. It has to stay open in a tab.

Without AI, in any terminal:

```
duckbord board                          # the board of the project
duckbord add . Backlog Check the login  # a new card
duckbord move . 12 Done
duckbord help
```

`duckbord` speaks the language you picked in Terminal_Duck, in any terminal; with none picked, the system's. The variable `DUCKBORD_LANG` (`es` or `en`) wins over both. To agents it always speaks English.

An agent cannot delete or archive a board, only ask for it. First a full copy is kept in `.duckbord/backups` of the project and another in the data of DuckBord, and DuckBord asks you. What other people will see (GitHub, Slack, calendars) is asked too.

The accounts of GitHub, Slack and Google are connected in the window of DuckBord and do not pass to the panel, which asks the window to publish. Deleting a board from the panel is asked by DuckBord in a dialog of the system.

It needs a DuckBord that supports agents; with an older one, the tab asks to update it. If it supports agents but not the panel, the list shows. The MCP server is in [DuckBord_MCP](https://github.com/DevKAlpha/DuckBord_MCP), with its tools and its security review.

#### Skill and MCP commands, at hand

The «Skill and MCP commands» topic of the guide (`?` button) puts together, agent by agent, what you type to use your skills, your commands and your MCP servers:

- **Of the agent:** each one's own commands for its skills and servers, such as `/skills` and `/mcp`.
- **Your skills and commands:** what you type for each one (`/deploy`, `/plugin:skill`, `$pdf`), with what it does, who it applies to and its plugin. «Copy» leaves it on the clipboard, ready to paste in the agent.
- **Skills the agent uses by itself:** those of Gemini CLI and OpenCode, and those that say `user-invocable: false`. They are not called: the agent uses them when the task fits.
- **MCP servers:** how their prompts are called in Claude Code (`/server:prompt` in the `/` menu) and, if you tried it in «Extensions», their tools.

The search box filters by command, name, description or plugin. The files of all your projects and those of the project of the terminal in use are read, as in «Extensions»: nothing runs or connects. «Open Extensions» opens that window, where a server is tried.

| Agent              | How a skill or a command is called                                                 | Its commands for skills and MCP                                                                 |
| ------------------ | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Claude Code        | `/name`; of a plugin, `/plugin:name`; in a subfolder of `commands`, `/folder:name` | `/skills`, `/mcp`, `/plugin` and `/mcp__server__prompt`                                         |
| Codex              | `$name`, inside your message                                                       | `/skills`, `$` (the list of skills) and `/mcp`                                                  |
| Gemini CLI         | Skills, it uses by itself; a command, `/name` (`git/commit.toml` is `/git:commit`) | `/mcp` (`auth`, `reload`), `/skills`, `/commands` and `/extensions`; an MCP prompt, by its name |
| OpenCode           | Skills, it uses by itself; a command, `/name`                                      | `opencode mcp list`, in the shell                                                               |
| GitHub Copilot CLI | The app does not read its skills or its commands yet                               | `/skills`, `/mcp` (`list`, `show`, `auth`, `reload`) and `/plugin`                              |

### Autopilot

The autopilot answers for you an agent that asks for permission, by your rules. It turns on in each terminal with its button of the bottom bar or with `Ctrl+Shift+A`. The first time you choose your `.md` file or create an example one, and each project remembers its own.

While it is on, its mark is a robot duck: an antenna with a red light, a visor that shines and a metal body, with the shape of the small duck of the tabs. It shows on the tab of the terminal, on its button of the bottom bar and in its bar at the top. When it is off, the button shows a paper plane.

```markdown
## Allow

- edit: src/**/*.css
- command: npm test

## Deny

- command: git push*
- delete: **

## Ask

- edit: package.json
```

- **Actions:** `edit`, `create`, `delete`, `read`, `command`, `web` and `duckbord`.
- **In Spanish too:** `## Permitir`, `## Rechazar` and `## Preguntar`, with `editar`, `crear`, `borrar`, `leer`, `comando`, `web` and `duckbord`, mean the same. A new rule is written in the language of the file.
- **Paths:** relative to the folder of the project. `*` works inside a folder and `**` in any folder.
- **Commands:** with `*` as a wildcard.
- **Web:** the domain.
- **DuckBord:** the name of the tool: `duckbord: cards_edit`. Deleting, archiving or restoring a board, changing the settings and publishing outside are always asked.
- **How it decides:** a «Deny» rule always wins; among the others, the most concrete one. On rejecting, the agent receives the reason and looks for another way.
- **What the rules do not cover** is asked to you in a panel with «Accept» and «Reject», and the terminal offers you the rule: the exact file or command. It is added to your `.md` only if you tick the box.
- **You are always asked,** whatever the rules say: what is outside the folder of the project, credentials (`.env`, keys) and destructive commands (`rm -rf`, `git push --force`, `git reset --hard`…).
- **«Log»** shows each decision: what the agent asked for, who answered, with which rule and when.
- A badly written line does not apply: the pilot points it out with its number when it turns on.
- If you edit the file, the next request already uses the new rules.

The rules are read as they are: without AI and without the internet, always the same. For now the pilot only answers Claude Code (tested with version 2.1.346). With other agents, the terminal tells you and you answer in the agent.

#### From the plan to the pilot

If you plan with Claude Code (its plan mode, `Shift+Tab`) in a project without rules and with the pilot off, the terminal offers to prepare the rules file while you plan:

- **«Yes, prepare it»** creates the file with the three sections empty. The permissions you answer in the bar of the pilot are written down as rules (the box comes ticked); what you answer in the agent itself is not.
- **When the plan waits for your approval,** the files of the project it names (`edit` and `create`, because a plan does not say which ones are new) and its build or test commands between backquotes are added to «Allow»: `npm test`, `cargo test`, `git commit`… Never `git push`, `git reset`, nothing outside the project, nor credentials, nor commands with `|`, `;`, `&` or `>`. The plan is read from the file where Claude Code keeps it, and if it does not find it, from the screen.
- **Then you choose how it goes on:** «Use these rules» turns the pilot on, «Use a file of mine…» takes your own `.md`, and «No pilot» leaves the file without turning anything on. You approve the plan in the agent: the pilot never answers it.
- **«Not now»** stays quiet until you close the agent. **«Do not offer it again»** turns it off:

```toml
[autopilot]
suggest_on_plan = false
```

### Log and faults

The terminal writes down what happens to it in a log, to check that it works well and so that a fault is not lost. The «Log and faults» topic of the guide (`?` button) shows it:

- **What it writes down:** unexpected closes of the app, errors of the window, shells that do not open or close with an error right after opening, files that could not be read or saved, and what is slow: the start, opening a shell and operations of more than a second.
- **History of faults:** each fault shows once, with how many times it has happened, since which version and when was the last. A red dot on `?` tells about new faults until you open the topic; warnings (something slow) show in the list but do not light it.
- **Check now:** it checks that the settings are read, that the settings and data folders can be written, the shells and the one it opens by default, the prompt marks, the version of WebView2, the history, the last session, the updates and the start time.
- **Sharing it:** «See report» shows exactly what would be shared. «Report», on each fault, or «Prepare issue on GitHub» copy the report and open a new issue of the repository with a summary; you paste the report, check it and send it yourself. The app never sends anything by itself.
- **What it never writes down:** the commands you type, what the terminals show, the clipboard, your environment variables or the content of your files. Before a line is written, keys and tokens are covered with `•••` and your user folder is written `~`.

«Open folder of the log» shows it in the explorer, and «Clear log» empties the log and the history. With `level` in `[log]` you choose the least that is written down; the history of faults is always kept:

```toml
[log]
level = "warn"              # "info" (everything), "warn" (warnings and faults) or "error"
```

### Customise

`Ctrl+Shift+S` opens the settings file. Changes apply on saving. If the file has an error, the terminal shows it and keeps the previous settings.

```toml
[theme]
preset = "light"            # "console", "dark", "light" or "high-contrast"
background = "#fdf6e3"      # any colour replaces the one of the theme
accent = "#b58900"

[theme.ansi]                # the 16 colours programs use
red = "#dc322f"

[cursor]
style = "bar"               # "block", "bar" or "underline"
blink = false

[background]
image = 'C:\Users\you\Pictures\background.png'
dim = 0.75                  # 0 = whole picture, 1 = it does not show
[font]
family = "Cascadia Code, monospace"
size = 15
```

The background picture shows in the tabs opened after setting it.

#### Templates

«Templates», in «Settings» of the sidebar (`Ctrl+Shift+P`), opens a menu with each look drawn as it is: its duck and its name, over its colours. The template in use shows marked. The arrows move, `Enter` chooses and `Esc` closes. They serve two things: changing the look with a click and seeing how a customisation is written. After applying one, «Customise» opens your file with the text of the template, commented, for you to change it your way. The template comes in the language of the app.

Each template has its own character: letter, colours and a duck with its hat and its letters.

| Template   | Kind     | Letter                     | Duck: hat, letters                        | What it teaches                                               |
| ---------- | -------- | -------------------------- | ----------------------------------------- | ------------------------------------------------------------- |
| Original   | Simple   | Unifont                    | battered grey top hat with a ghost, white | The factory look (router console), with everything at hand    |
| Midnight   | Simple   | IBM Plex Mono              | blue with a golden band, blue             | `preset` changes all colours; a few lines touch them up       |
| Cloud      | Simple   | Fira Code                  | sky blue, blue                            | A light theme with a bar cursor                               |
| Lighthouse | Simple   | Atkinson Hyperlegible Mono | yellow, yellow                            | High contrast and a big letter, to read without effort        |
| Amber      | Simple   | VT323                      | amber, amber                              | Touching up a few colours of a theme without writing it whole |
| Fjord      | Detailed | Red Hat Mono               | snow hat with a blue band, cold           | All colours, the font and the cursor, in cold blues           |
| Vampire    | Detailed | Victor Mono                | purple with a red band, pink              | The 16 colours of the programs, very bright                   |
| Parchment  | Detailed | Courier Prime              | leather, ochre                            | A light theme written colour by colour, as on a typewriter    |
| Phosphor   | Detailed | Share Tech Mono            | green, green                              | A single colour in several tones, like an old monitor         |

All letters come included in the terminal. The palettes of Fjord, Vampire and Parchment start from Nord, Dracula and Solarized.

- A template only replaces the `[font]`, `[cursor]` and `[theme]` sections of your file. The shell, the agents, the background picture and the rest of your settings stay as they were.
- What you had written in those three sections is replaced. Before changing anything, your file is copied as `config.backup.toml` in the same folder. Only one copy is kept: the one of the last change.

The file is created on the first start, with comments that explain each option:

| System  | Path                                                 |
| ------- | ---------------------------------------------------- |
| Windows | `%APPDATA%\terminal\config.toml`                     |
| Linux   | `~/.config/terminal/config.toml`                     |
| macOS   | `~/Library/Application Support/terminal/config.toml` |

### Language

Terminal_Duck speaks Spanish and English. The first time it opens, and the first time after updating from a version that did not ask, it asks in both languages which one you want, with the one of the system marked. «Language», in «Settings» of the sidebar, changes it at once and without restarting: the window, the help, the news, the help line, the notices and the messages of the native process move to the new language.

The choice is saved in `config.toml` as `language = "en"` or `"es"`. Without that line, the terminal speaks the language of the system: Spanish if Windows or Linux is in Spanish, English otherwise.

- **Settings:** the comments of `config.toml` are written in the chosen language. If you change language and your file is still the factory one, it is written again in the new language; if you already touched it, only the `language` line changes.
- **Templates and rules:** the look templates and the new rules files of the autopilot come in the chosen language. The pilot reads rules in both.
- **Tab names:** the `[tabs] title` template accepts the gaps in both languages: `{task}`, `{agent}`, `{command}` and `{shell}`, or `{tarea}`, `{agente}` and `{comando}`.
- **Installing:** the install commands speak the language of the system, and `README.txt` and `LEEME.txt`, the same in Spanish, are installed next to the program.

### Where the files are

The terminal uses three folders, each with one job. To open one, paste its path in the bar of the file explorer.

| Folder   | What is there                                                                 | Windows                                | Linux                                                 |
| -------- | ----------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------- |
| Program  | The app, the uninstaller, `README.txt` and `LEEME.txt`                        | `C:\Program Files (x86)\Terminal_Duck` | `/usr/bin/terminal-duck` and `/usr/lib/Terminal_Duck` |
| Settings | `config.toml`, its copy and your projects                                     | `%APPDATA%\terminal`                   | `~/.config/terminal`                                  |
| Data     | Remembered commands, pasted pictures, the last session and the log of the app | `%LOCALAPPDATA%\terminal\data`         | `~/.local/share/terminal/data`                        |

- `README.txt` (and `LEEME.txt`, in Spanish), in the folder of the program, explains file by file what each thing is, how to open the terminal from another terminal, how to check an installer with its SHA-256 sum and how to uninstall.
- Deleting the data folder breaks nothing: only the remembered commands, the pasted pictures, the last session and the log are lost. Deleting the settings one brings back the factory look.
- Uninstalling touches neither the settings nor the data.
- Earlier versions kept the data loose next to the program. When this version opens they move by themselves to `data`.
- The settings and data folders are called `terminal`, and the identifier of the app is `com.devkalpha.terminal`: they come from the earlier name of the app and are kept so that nothing you already had is lost.

## Under the hood

How the terminal is made and which decisions protect it. You do not need to read this to use it.

### Architecture

Terminal_Duck is a [Tauri 2](https://tauri.app) application: a native process written in Rust that owns the shells, and a web window (WebView2 on Windows, WebKitGTK on Linux, WKWebView on macOS) that draws. The window never touches the system by itself: everything goes through a closed set of commands.

#### Layers

```
┌──────────────────────────────── window (ui/) ─────────────────────────────────┐
│ React + TypeScript + Tailwind                                                │
│ xterm.js (WebGL)  ·  Zustand stores  ·  banner, sidebar, bars                │
└───────────────▲──────────────────────────────────────────────┬───────────────┘
                │ events and binary channels                   │ invoke (IPC)
┌───────────────┴──────────────────────────────────────────────▼───────────────┐
│ src-tauri: IPC commands, shared state, watching the settings                 │
├───────────────────────────────────────────────────────────────────────────────┤
│ crates/pty    crates/shell    crates/config    crates/history                │
│ crates/tools  crates/context  crates/paste  crates/browser                   │
│ crates/extensions  crates/diagnostics  crates/lang  crates/team              │
└───────────────▲──────────────────────────────────────────────┬───────────────┘
                │ output bytes                                 │ input bytes
        pseudo-terminal of the system (ConPTY · forkpty)  →  shell  →  programs
```

- **`crates/`** holds the logic. No crate knows the window: they receive data and return data, so they are tested without opening anything.
- **`src-tauri/`** only connects: it owns the window, exposes the crates as commands and forwards their events.
- **`ui/`** draws and decides what to ask for. The logic of the interface lives in pure functions with tests (`ui/src/stores`); the components only paint.

#### What each crate does

| Crate                 | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/pty`          | One session = one process joined to a pseudo-terminal (`portable-pty`: ConPTY on Windows, forkpty on Unix). It delivers the output in blocks of up to 8192 bytes through a callback. Dropping the session kills the process.                                                                                                                                                                                                                                                                                  |
| `crates/shell`        | Finds the installed shells, with their absolute path. Makes the prompt marks of each shell (module `integration`). Reads the folder the shell announces and turns printed text into reliable local paths (module `cwd`).                                                                                                                                                                                                                                                                                      |
| `crates/config`       | `config.toml`: reading, default values, live watching and format version. Themes (`theme`), templates (`templates`), saved projects (`workspace`), the last session (`session`) and folders of the app (`folders`). The commented file, the templates and the autopilot rules in Spanish and in English.                                                                                                                                                                                                      |
| `crates/history`      | Remembered commands in a text file, one per line. Decides what is not saved: credentials, commands that start with a space, entries of several lines or of more than 2000 characters.                                                                                                                                                                                                                                                                                                                         |
| `crates/tools`        | Reports what is installed (14 common tools, AI agents, `ssh`), the command that installs what is missing and what the project of a folder asks for, by the names of its files. It never runs an installer. Reads the computer names of `~/.ssh/config` (module `ssh`), never the keys.                                                                                                                                                                                                                        |
| `crates/context`      | The Git branch of a folder, read from the files of `.git` without starting `git`: it is checked after each command. Where Claude Code works and which is its conversation, read from the files it keeps (`claude`).                                                                                                                                                                                                                                                                                           |
| `crates/browser`      | The browser of the panel as the agents see it: the MCP tools and their JSON-RPC messages (`mcp`), the addresses it opens (`address`), the scripts that run in the page, the pointer included (`page`), and the entry that is added to or removed from the settings of each agent (`agents`).                                                                                                                                                                                                                  |
| `crates/extensions`   | What the user added from third parties, read from the files of each agent and of the app: MCP servers (`mcp`), plugins and extensions (`plugins`), skills, commands and hooks, with what is typed to call each one (`skills`), libraries of a project (`deps`), what deserves a look and how keys are hidden (`risk`), and the walk that puts it together (`scan`). It prepares the messages to try an MCP server (`probe`) and the query to OSV.dev (`osv`). It runs nothing and does not go to the network. |
| `crates/duckbord`     | The boards as the panel sees them, the permission of the web and the links that open a card (`card_link`)                                                                                                                                                                                                                                                                                                                                                                                                     |
| `crates/duckbord-mcp` | Checked copy of DuckBord_MCP: the server and the command `duckbord`. It is not edited here: `scripts/duckbord-mcp.mjs` brings it                                                                                                                                                                                                                                                                                                                                                                              |
| `crates/diagnostics`  | The log of the app and its history of faults, in the data folder: a text file that rotates at 1 MB and keeps three earlier ones (`log`), the faults grouped with their times and their version, up to 200 or 90 days (`faults`), what «Check now» measured, judged (`checks`), and the report in Markdown with the address of the new issue (`report`). Everything goes first through `redact`, which removes control characters, writes the user folder as `~` and covers keys. It sends nothing.            |
| `crates/team`         | Terminals that work together (`term-team`): the MCP tools the agents get and their JSON-RPC messages, their arguments, the cleaning of the text, the limit of messages a minute and what the agent reads back. The window keeps the terminals and delivers the messages.                                                                                                                                                                                                                                      |
| `crates/lang`         | The language of the app (`term-lang`): Spanish or English, the one of the system until the user chooses, and the macros `tr!` and `trf!`, which give each text in the language in use. The native process sets it at start and on each reload of the settings.                                                                                                                                                                                                                                                |
| `crates/paste`        | Reads the clipboard: text, copied files or a picture, which it saves as PNG (screenshots, as `Screen Shot N`). Deletes pictures older than 7 days.                                                                                                                                                                                                                                                                                                                                                            |

#### Path of a key and of the output

1. xterm.js turns the key into bytes (`onData`). Before sending them, `promptAssist` reads from the screen the line being typed.
2. The window calls `pty_write` with the id of the session. The native process writes the bytes into the pseudo-terminal.
3. The shell answers. One thread per session reads the pseudo-terminal and passes each block through `CwdScanner`, which looks for the folder announcement.
4. The block travels to the window through a binary channel, without going through JSON: a block can cut a UTF-8 character or an escape sequence in half, and xterm.js puts them back together.
5. xterm.js draws with WebGL. If the computer has no WebGL2, or the GPU loses the context, it goes on with its DOM drawing.
6. Another thread waits for the end of the process and tells through a second channel: the tab closes by itself.

On Windows, ConPTY asks for the position of the cursor at start (`ESC [ 6 n`) and the shell does not start until it gets an answer. xterm.js answers; what is typed before the session id is known is kept and sent in order.

Each session starts with `TERM=xterm-256color`, `COLORTERM=truecolor` and `FORCE_HYPERLINK=1` (the last one only if you do not have it defined already).

#### Prompt marks

A terminal only sees characters: it does not tell the command you type from the output around it. Suggestions, the help line and deleting by selection need to know it. Each shell is started so that it prints an invisible mark after its prompt (`OSC 133 ; B`, the one other terminals use), announces its folder and says how the last command ended (`OSC 133 ; D ; code`, 0 if it went well; cmd cannot say it). Nothing is written in your shell settings files: everything goes in arguments and variables of the process that is started.

| Shell                          | How the mark is added                                                                                                                         | How it announces the folder |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| PowerShell, Windows PowerShell | `-NoExit -Command` with a function that wraps your `prompt`: it reads first how the command ended and leaves `$?` as it was for your `prompt` | `OSC 9 ; 9 ; path`          |
| cmd                            | `PROMPT` variable, with `$E` as the escape character                                                                                          | `OSC 9 ; 9 ; $P`            |
| bash, Git Bash                 | `PROMPT_COMMAND` variable: adds the mark at the end of `PS1` if it is not there                                                               | `OSC 7 ; file://…`          |
| WSL                            | The same as bash, crossing to Linux with `WSLENV` (`PROMPT_COMMAND/u`)                                                                        | `OSC 7 ; file://…`          |
| zsh                            | `ZDOTDIR` points to a `.zshenv` of its own in the data folder, which gives zsh back its real folder and loads your files                      | `OSC 7 ; file://…`          |
| fish                           | `--init-command`: wraps `fish_prompt` and dims fish's own suggestion                                                                          | `OSC 7 ; file://…`          |

A shell without marks (`sh`, or a prompt that replaces ours) works as a normal terminal, without help while typing.

#### What a program prints is not to be trusted

Any program, or a file shown with `cat`, can print escape sequences. That is why:

- **Announced folder** (`local_folder`): only a local path with a drive letter (or absolute on Unix) is accepted. Never a network path (`\\computer\share`). Besides, it must exist. Inside WSL the path is only shown: it does not open.
- **Printed paths** (`local_path`): absolute, relative to the folder of the shell, `~` or `file://`. Texts of more than 1024 characters or with control characters are thrown away, and only paths that exist are underlined. At most 32 per line are checked.
- **Opening**: a folder opens in the explorer and a file shows selected in its folder. A file never opens with its program: if it were an executable, it would run.
- **Web links**: only `http` and `https`. The restriction is in the permissions of the window, not only in the interface. They open with a click, unless the click is selecting text (`opensLink`).

#### IPC commands

The window can only call these commands. The common rule: it sends identifiers, never paths or programs.

| Command                                                                                           | What it does                                                                                        | What it prevents                                                                                                                                          |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_shells`, `list_tools`, `list_agents`                                                        | What was found on the computer                                                                      |                                                                                                                                                           |
| `list_programs(shell_id)`                                                                         | Programs of the `PATH` of that shell, for the help line                                             |                                                                                                                                                           |
| `pty_spawn(shell_id, start_in, cols, rows)`                                                       | Starts a shell and returns the session id                                                           | Only shells found, and only in the folder or the start folder of a project, the start folder of General, a folder saved for that terminal or the user one |
| `pty_write`, `pty_resize`, `pty_kill`                                                             | Input, size and end of a session                                                                    | A session that no longer exists is ignored                                                                                                                |
| `session_place(id)`                                                                               | Folder and Git branch of the session: the folder of the agent, if it says where it works            |                                                                                                                                                           |
| `open_folder(id)`                                                                                 | Opens in the explorer the folder where the agent of the session works, or the one of its shell      | Only folders that exist; never a file                                                                                                                     |
| `paths_exist`, `reveal_path`                                                                      | Links of printed paths                                                                              | The rules of `local_path`                                                                                                                                 |
| `image_preview`                                                                                   | The bytes of a picture named in the terminal, for its thumbnail                                     | The rules of `local_path`; only PNG, JPG, WebP or GIF (never SVG), up to 25 MB                                                                            |
| `get_config`, `open_config_file`, `first_run`                                                     | The settings and their file; whether the app opens for the first time on this computer              |                                                                                                                                                           |
| `list_templates`, `apply_template(id)`                                                            | Look templates, in the language of the app                                                          | Copies the file first as `config.backup.toml`                                                                                                             |
| `read_background`                                                                                 | The bytes of the background picture                                                                 | Only the file of your settings: PNG, JPG, WebP or GIF, up to 25 MB                                                                                        |
| `load_workspace`, `save_workspace`, `pick_folder`                                                 | Saved projects and folder dialog of the system                                                      |                                                                                                                                                           |
| `load_session`, `save_session(session)`                                                           | The last session, to open it again                                                                  | Rust sets the folder of each terminal, from what its shell announced; the window can only repeat one it already knows                                     |
| `set_agent(id, agent)`, `agent_conversation(id)`                                                  | Which agent runs in the session, and its conversation                                               | Only the name of the program and an id shaped like a UUID. It only reads the Claude Code files of the folder of the session                               |
| `history_list`, `history_add`                                                                     | Remembered commands                                                                                 | The filter of `crates/history`                                                                                                                            |
| `clipboard_paste`                                                                                 | Text, files or a picture of the clipboard                                                           |                                                                                                                                                           |
| `ssh_status`                                                                                      | Whether there is `ssh` and the computers of `~/.ssh/config`                                         | Reads names, never keys; at most 1 MB                                                                                                                     |
| `set_attention(count, ask)`                                                                       | Agents that wait: title of the window, taskbar and attention notice                                 | Only a number                                                                                                                                             |
| `notify_user(title, body)`                                                                        | Notice of the system with what an agent asks for, if the window is not in use                       | Short text without control characters                                                                                                                     |
| `internet_online`                                                                                 | Whether there is internet, as Windows says: `null` where it does not say                            | It only reads; the app sends nothing to the network to find out                                                                                           |
| `autopilot_rules`, `autopilot_choose`, `autopilot_create`, `autopilot_open`, `autopilot_add_rule` | The autopilot rules file of a project                                                               | The window names a project, never a file; a rule is written only if the user approves it                                                                  |
| `autopilot_plan(tail)`                                                                            | The plan Claude Code asks to approve, to take its rules                                             | Only a recent `.md` of the plans folder of Claude Code whose name ends that way                                                                           |
| `update_status`, `update_install_now`                                                             | The new version and how its download goes, and installing it now                                    | Only installs a file with the signature of Terminal_Duck, and only if you ask or on closing                                                               |
| `update_look`                                                                                     | Looks now for new versions of the application and of BrowserSkynnet                                 | The button «Check now» asks for it; the address is fixed                                                                                                  |
| `set_update_check(on)`                                                                            | Writes `check` in `[updates]`                                                                       | Only `true` or `false`                                                                                                                                    |
| `set_start_folder(path)`                                                                          | Writes `start_folder` in the settings file, or removes it                                           | Only a folder that exists                                                                                                                                 |
| `set_default_shell(id)`                                                                           | Writes `default_shell` in the settings file                                                         | Only a shell found on the computer                                                                                                                        |
| `set_language(code)`, `system_language`                                                           | Writes `language` in the settings file and changes the language at once; the language of the system | Only `es` or `en`. The comments are written again only if the file is the factory one                                                                     |
| `set_shortcut(action, keys)`                                                                      | Changes or resets a shortcut in `[shortcuts]`                                                       | Only an action name and a short combination, without control characters                                                                                   |
| `code_watch(id)`, `code_unwatch`, `code_read(id)`                                                 | Watches the folder of the session and reads a file that changed                                     | The window names a session or a file seen changing, never a path; up to 512 KB, text only                                                                 |
| `browser_new_tab`, `browser_go`, `browser_step`, `browser_close_tab`                              | Tabs of the browser of the panel                                                                    | Only `http` and `https` addresses; never the pages of the app itself                                                                                      |
| `browser_view`, `browser_place`, `browser_tabs`                                                   | Where and when the tab shows                                                                        |                                                                                                                                                           |
| `browser_stop_agent(id, stop)`                                                                    | Takes the tab away from its agent, or gives it back                                                 |                                                                                                                                                           |
| `agent_browser_set(on, tell_agents)`                                                              | Opens or closes the pipe of the agents, and tells them                                              | Only writes the `terminal-duck-browser` and `terminal-duck` entries; a file with comments is not touched                                                  |
| `team_answer(ask, ok, value)`                                                                     | The answer of the window to what the agent of a terminal asks about the others                      | Only answers a request that waits; it is dropped after 3 seconds                                                                                          |
| `extensions_scan(project_id, id)`                                                                 | Reads what was installed from third parties for a project or for the folder of a session            | Only reads files; the window receives ids and texts with keys hidden                                                                                      |
| `extensions_probe(item_id)`                                                                       | Tries an MCP server: starts it or connects, asks for its tools and stops it                         | The window names an element of the last scan, never a command or an address; the window asks for confirmation first                                       |
| `extensions_vulns`                                                                                | Asks OSV.dev which packages have known vulnerabilities                                              | Only the name, the ecosystem and the version of each package                                                                                              |
| `extensions_reveal(item_id)`                                                                      | Shows in its folder the file that declares an element                                               | Never opens it with its program                                                                                                                           |
| `duckbord_view(board, web, start)`, `duckbord_show(board, web)`                                   | Reads the boards, or opens DuckBord                                                                 | It only starts DuckBord with `start`; the board is an id                                                                                                  |
| `duckbord_agents_set(on)`                                                                         | Adds or takes away the server `duckbord` of the agents and the command of the PATH of the user      | The program is always the one next to the app                                                                                                             |
| `duckbord_web`, `duckbord_web_set(on)`                                                            | Whether the boards of the browser may be used                                                       | Only after accepting it in the browser                                                                                                                    |
| `duckbord_page_show(board, area)`, `duckbord_page_hide`                                           | Shows DuckBord in the panel, or hides it                                                            | The board is an id; the view only loads `duckbord.localhost`, which the DuckBord of this computer answers                                                 |
| `duckbord_page_at`                                                                                | The board that was opened inside that view                                                          | Only an id, checked; it reads the address of the view                                                                                                     |
| `duckbord_card`                                                                                   | The card a link asked for, once                                                                     | Only two ids, checked letter by letter                                                                                                                    |
| `set_plan_suggestion(on)`                                                                         | Writes `suggest_on_plan` in `[autopilot]`                                                           | Only `true` or `false`                                                                                                                                    |
| `diag_record(level, area, code, message)`                                                         | Writes down an error of the window, an order that failed or something slow                          | Only the areas `ui`, `ipc` and `perf`, a code of lower-case letters and 20 per minute; the message is cleaned in the native process                       |
| `diag_ready`                                                                                      | The window is drawn: measures the start once                                                        |                                                                                                                                                           |
| `diag_faults`, `diag_seen`, `diag_clear`                                                          | The history of faults: reading it, marking it as seen and deleting it with the log                  |                                                                                                                                                           |
| `diag_check`                                                                                      | «Check now»                                                                                         | Writes and deletes a test file in the folders of the app, nothing else                                                                                    |
| `diag_report`                                                                                     | The report that can be shared, in the language of the app                                           | It comes out already clean of keys and of the user name                                                                                                   |
| `diag_issue(fault)`                                                                               | Opens a new issue of Terminal_Duck with a summary                                                   | The address is fixed; the window names a fault by its area, its code and its first time                                                                   |
| `diag_reveal`                                                                                     | Shows the log in the explorer                                                                       | Never a path the window sends                                                                                                                             |

Events towards the window: `config-changed`, with the new settings after the file is saved; `config-error`, with the reason if the file has an error; `update-changed`, with each step of a new version, from the moment it is known until it is ready; `code-changed`, with each file that changes in the watched folder; `browser-tabs` and `browser-reveal`, with the tabs of the browser and the one an agent has just opened; and `diag-fault`, with each fault or warning written down.

#### Configuration

A readable TOML file. All keys are optional: a missing one takes its default value, and an unknown key is ignored. The folder is watched, not the file, because many editors replace the file on saving. A file with an error does not apply: the previous settings are kept and the window shows the reason.

| Key                                                                    | Default                                       | What it controls                                                                                                                                                                                             |
| ---------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version`                                                              | `1`                                           | Format of the file. A file of a higher version is rejected with a notice                                                                                                                                     |
| `language`                                                             | the terminal asks                             | `en` or `es`: the language of the window, the help, the notices and the messages. Without the line, the one of the system                                                                                    |
| `default_shell`                                                        | the terminal asks                             | `pwsh`, `powershell`, `cmd`, `git-bash`, `wsl`, `bash`, `zsh` or `fish`                                                                                                                                      |
| `start_folder`                                                         | your user folder                              | Folder where the terminals of General start                                                                                                                                                                  |
| `scrollback`                                                           | `5000`                                        | History lines per tab                                                                                                                                                                                        |
| `padding`                                                              | `4`                                           | Margin between the text and the sides of the window, in pixels (on top, half)                                                                                                                                |
| `linux_commands`                                                       | `true`                                        | On Windows, adds the Unix tools of Git at the end of the `PATH`                                                                                                                                              |
| `[font] family`                                                        | `Unifont, JetBrains Mono, …`                  | CSS list: the first available font wins                                                                                                                                                                      |
| `[font] size`                                                          | `16`                                          | Base size. Zoom is added without being saved (from 6 to 48)                                                                                                                                                  |
| `[font] line_height`                                                   | `1.0`                                         | Line height, as a multiple of the size                                                                                                                                                                       |
| `[cursor] style`, `blink`                                              | `block`, `true`                               | `block`, `bar` or `underline`                                                                                                                                                                                |
| `[theme] preset`                                                       | `console`                                     | `console`, `dark`, `light` or `high-contrast`                                                                                                                                                                |
| `[theme]` colours                                                      | those of the theme                            | `background`, `foreground`, `cursor`, `selection`, `accent`                                                                                                                                                  |
| `[theme]` duck                                                         | those of the theme                            | `hat`, `hat_band` (its band) and `title` (letters of TERMINAL_DUCK)                                                                                                                                          |
| `[theme.ansi]`                                                         | those of the theme                            | The 16 numbered colours: `black`…`white` and `bright_black`…`bright_white`                                                                                                                                   |
| `[background] image`, `dim`                                            | `""`, `0.75`                                  | Background picture and how much the background colour covers it                                                                                                                                              |
| `[input] suggestions`                                                  | `true`                                        | Suggestion in grey after the cursor                                                                                                                                                                          |
| `[input] hints`                                                        | `true`                                        | Help line under the terminal                                                                                                                                                                                 |
| `[input] history_size`                                                 | `1000`                                        | Remembered commands. `0` remembers none                                                                                                                                                                      |
| `[input] select_with`                                                  | `shift`                                       | Key that, with the arrows, selects text of the command: `shift` or `ctrl`                                                                                                                                    |
| `[updates] check`                                                      | `true`                                        | Looks for new versions on GitHub when it opens and every 6 hours                                                                                                                                             |
| `[notifications] sound`, `volume`, `badge`, `system`, `done`, `failed` | `true`, `0.5`, `true`, `true`, `true`, `true` | The duck, the numbers and the notice of the system when an agent waits for your answer; with `done`, also when it finishes, with «:D»; with `failed`, when a command or an agent ends in an error, with «:(» |
| `[autopilot] suggest_on_plan`                                          | `true`                                        | When planning with Claude Code, offer the rules of the pilot taken from the plan                                                                                                                             |
| `[session] restore_screen`                                             | `true`                                        | Save the text of each shell to show it when the app opens again                                                                                                                                              |
| `[tabs] show_folder`                                                   | `true`                                        | After the name of each tab, the folder it works in                                                                                                                                                           |
| `[tabs] title`                                                         | `"{task}"`                                    | The name of the tabs you have not named: `{task}`, `{agent}`, `{command}` and `{shell}` (or `{tarea}`, `{agente}`, `{comando}`)                                                                              |
| `[sets] agent_tools`                                                   | `true`                                        | Making a set turns «Agents» on if it was off: the browser and the other terminals for its agents                                                                                                             |
| `[claude_code] classic_view`                                           | `true`                                        | Claude Code opens its classic view, which leaves the conversation in the history of the terminal                                                                                                             |
| `[log] level`                                                          | `"info"`                                      | The least that is written in the log: `info`, `warn` or `error`. The history of faults is always kept                                                                                                        |
| `[shortcuts]` action = combination                                     | the factory ones                              | Changed shortcuts: `new-tab`, `paste`, `go-to-tab`… (the `F1` list edits them)                                                                                                                               |
| `[[agents]] name`, `command`                                           | none                                          | Own entries of the new tab menu                                                                                                                                                                              |

A theme starts from a `preset` and any colour written replaces it. xterm.js raises the contrast of the text up to 4.5:1 (WCAG AA) when a program prints grey on the background.

Without `language`, the terminal asks for the language when it opens. Without `default_shell` and with more than one shell installed, it asks which one you want. Both answers are written in the file. «Language» and «Default shell» in the sidebar do the same, and «Change» in the list of shortcuts with `[shortcuts]`: they change one line and leave your comments and the rest untouched.

If your file keeps, untouched, the theme or font lines an earlier version wrote, they are updated once on opening. A value you changed is not touched.

#### What is saved on disk

| File                          | Format   | Content                                                                                                                                                                                                                     |
| ----------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config.toml`                 | TOML     | Your settings                                                                                                                                                                                                               |
| `config.backup.toml`          | TOML     | The settings before the last template applied                                                                                                                                                                               |
| `workspace.json`              | JSON     | Projects, with their sets: name, folder, start folder, what each terminal runs and the folder you saved for it. Never its output                                                                                            |
| `data/session.json`           | JSON     | The last session: tabs, groups, the folder of each terminal, what it was running, the conversation of each agent and, with `restore_screen`, up to 5000 lines of text of each shell. A terminal closed with its × leaves it |
| `data/history.txt`            | Text     | Remembered commands, one per line, the oldest first                                                                                                                                                                         |
| `data/pasted/`                | PNG      | Pasted pictures. Deleted after 7 days                                                                                                                                                                                       |
| `data/shell/zsh/.zshenv`      | Text     | Startup file for zsh. Rewritten only if it changes                                                                                                                                                                          |
| `data/logs/terminal-duck.log` | Text     | The log: one line per event, with the time (UTC), its level, its area and its code. Past 1 MB it starts another and keeps three earlier ones (`.1.log`…`.3.log`). Never commands, output of the terminals or the clipboard  |
| `data/logs/faults.json`       | JSON     | The history of faults: each one with its times, its first and its last version and whether you already saw it. Up to 200, and one that has not happened for 90 days is forgotten                                            |
| `autopilot.json`              | JSON     | Which rules file each project uses                                                                                                                                                                                          |
| `autopilot/*.md`              | Markdown | The example rules files you create from the terminal                                                                                                                                                                        |

The data is in the local folder of the computer, not in the one synced with the account: the history may hold what the filter did not see. The width of the sidebar, the share of the split view, whether the bar is hidden, the width of the side panel, whether it is open, whether «Agents» is on, whether closing asks about the folders and the last version whose news you saw are kept in the storage of the window. The browser of the panel keeps nothing: its profile is private. Outside these folders, only the `terminal-duck-browser` entry is written in the settings of each agent, when «Agents» is turned on or off.

#### The interface inside

| Module (`ui/src`)                                                                    | Role                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ipc.ts`                                                                             | The only calls to the native process, with their types                                                                                                                                                       |
| `i18n`, `components/LanguagePicker`                                                  | The language of the window: `tr('Cerrar', 'Close')` next to each text, the question of the first start and the «Language» row. Long data (the help, the news, the help line) has its English twin, `*.en.ts` |
| `stores/tabs`                                                                        | Tabs, projects and split view; what is saved and what is not                                                                                                                                                 |
| `stores/tabNames`                                                                    | The name of each tab: yours, or the `[tabs] title` template with what it does (the task of its agent, the command at work or its shell)                                                                      |
| `stores/settings`                                                                    | Loaded settings, zoom, sizes of the window, templates                                                                                                                                                        |
| `stores/inputLine`, `promptAssist`                                                   | Read from the screen the line being typed, from the prompt mark                                                                                                                                              |
| `stores/guide`, `guideData`                                                          | Help line: what a command does, whether it belongs to another system, typos (two letters swapped, or one letter of difference in long names) and their fix                                                   |
| `stores/history`                                                                     | Suggestion: the most recent remembered command that starts the same                                                                                                                                          |
| `stores/paste`                                                                       | What comes in on pasting: cleaning of control characters, confirmation of several lines, quotes of each shell, which agents receive the picture by their own key                                             |
| `components/PicturePreview`, `stores/pastedStack`                                    | Real thumbnails of the pasted pictures and of the path under the pointer; the pile of the pasted ones and when each one goes                                                                                 |
| `stores/pathLinks`, `components/pathLinks`                                           | Printed paths turned into links                                                                                                                                                                              |
| `stores/remote`                                                                      | The only place that builds an `ssh` command, with the computer name validated                                                                                                                                |
| `stores/shortcuts`, `stores/keys`                                                    | The actions with their factory combinations and yours: which key is a shortcut, which combination can be used and the `F1` editor                                                                            |
| `stores/working`, `components/DuckWorking`, `DuckMark`                               | The ducks: the one that swims while a command works, when it shows and the time; the frames of the one that swims, the one that asks, the one that celebrates and the one that sleeps                        |
| `stores/banner`, `components/Welcome`                                                | The banner: dot grids turned into shapes                                                                                                                                                                     |
| `components/TerminalPane`                                                            | One tab: an xterm.js screen joined to a session                                                                                                                                                              |
| `components/agentHole`                                                               | The gap an agent leaves under its box when it gets shorter: the view leaves it under the screen                                                                                                              |
| `components/Sidebar`, `PixelIcon`, `stores/pixelIcons`                               | Sidebar, its «Settings» card and the icons of the app, dot by dot                                                                                                                                            |
| `components/NameInput`, `stores/agentTint`                                           | Renaming in place, and the colour of each agent on its tab and its row                                                                                                                                       |
| `stores/permissions`                                                                 | Reads from the end of the screen the request for permission of an agent: what it asks for and with which keys it is answered                                                                                 |
| `stores/asks`                                                                        | Everything an agent asks to go on (a permission, its plan, a question with options) and the text of its notice                                                                                               |
| `stores/autopilot`, `components/AutopilotPanel`                                      | The autopilot rules: reading them in both languages, deciding with the safety limits and offering the rule                                                                                                   |
| `stores/planning`                                                                    | From the plan to the pilot: the plan mode of Claude Code on screen and the rules a plan suggests                                                                                                             |
| `stores/team`, `components/TeamFlight`                                               | Terminals that work together: the list the agents see, the queue of each terminal and when a message is delivered, the messenger duck, the marks of the pairs and the line between their cards               |
| `stores/attention`, `duckSound`, `components/AttentionMarks`                         | Which terminals wait, the sound of the duck (Web Audio) and the yellow numbers                                                                                                                               |
| `stores/update`, `components/UpdateButton`, `components/UpdatesPanel`                | The new version and its download, its icon with a blue dot, «Updates» and the version said with a letter (0.3.0 is 0.3A)                                                                                     |
| `stores/extensions`, `components/ExtensionsView`, `ExtensionsPanel`                  | «Extensions», in «Settings»: what was installed from third parties, what each warning says and the result of trying a server or searching vulnerabilities                                                    |
| `stores/helpTopics`, `agentCommands`, `components/HelpPanel`, `HelpCommands`         | The guide of the `?` button: topics, their shortcuts, the reach of the terminal and the skill and MCP commands of each agent, with those of this computer                                                    |
| `stores/releaseNotes`, `stores/news`, `components/NewsPanel`                         | «What's new»: what each version brings, written by hand next to the code in both languages, which versions you have not seen and the window that tells them, drawn like the menus                            |
| `stores/diagnostics`, `components/HelpLog`                                           | «Log and faults»: the history, «Check now», the report and the issue, and the red dot of `?`                                                                                                                 |
| `ipcWatch`, `watchErrors`, `components/ErrorBoundary`                                | Which calls to the native process are written down (those that fail without failing being an answer, and those of more than a second), the errors nothing caught and the «Something failed» screen           |
| `components/ShellPicker`                                                             | The question of the first start: which shell to open by default                                                                                                                                              |
| `components/TemplateMenu`, `DuckPicture`                                             | The templates menu, each one drawn with its duck                                                                                                                                                             |
| `components/PopupMenu`, `stores/popupMenu`                                           | The other menus (new terminal, folders, Cinema Duck): drawn by the app, as wide as their longest text and always inside the window                                                                           |
| `components/StatusBar`, `HintBar`, `TabBar`, `ToolsBar`, `Divider`, `ShortcutsPanel` | The other pieces of the window. `stores/tabLayout` says how much room each tab has: with many, the folder, the marks and the × give way without piling up                                                    |

Inactive tabs stay mounted and hidden: their screen and their history survive the change of tab, and the shell lives as long as the tab. Only the terminals in sight draw with WebGL: a hidden one goes back to DOM drawing, which draws nothing while it is not seen, and gets a new WebGL when it shows. All share a cache of drawn letters, and a hidden one with WebGL kept an old copy of it (wrong letters on coming back); besides, this way the WebGL contexts a page accepts do not run out. xterm.js uses the width tables of Unicode 11, so that emojis and wide characters do not move the cursor on the screens of the agents.

`Shift+Enter` is sent as `ESC` + `Enter`: it is what AI agents read as «new line, do not send yet».

#### Installers

| System  | Package                         | How it is made                                                                                                                                                                        |
| ------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows | `terminal-duck-setup-x64.exe`   | NSIS, for the whole computer, with the WebView2 installer inside, in Spanish or English by the language of Windows. The template is Tauri's with one line changed: the default folder |
| Debian  | `terminal-duck-amd64.deb`       | Declares WebKitGTK and GTK as dependencies; `apt` installs them                                                                                                                       |
| Fedora  | `terminal-duck-x86_64.rpm`      | The same, with `dnf`, `yum` or `zypper`                                                                                                                                               |
| Others  | `terminal-duck-x86_64.AppImage` | Carries inside everything it needs; asks for no root permissions                                                                                                                      |

Each version is published with `SHA256SUMS`, the signature of each package (`.sig`) and `latest.json`, the file the updater reads. The scripts `install/install.ps1` and `install/install.sh` download only over `https`, compare the sum before running anything and accept a local folder as source to install offline.

### Security

A terminal runs what it is asked; what it must prevent is something running without you asking.

- **The window loads nothing from outside.** Only its own files, with a strict content policy: no `object`, no `base`, no forms and no frames. The developer tools of the browser do not exist in the installed version. The pages of the browser of the panel go in separate views, with a private profile: only `http` and `https`, never `file:` nor the pages of the app itself, without downloads or new windows.
- **Minimal permissions.** The window can use the clipboard, full screen and open `http` and `https` addresses. Nothing else. Each command of the app needs its permission, and only the main view has them: a page of the browser of the panel cannot call any, wherever it comes from.
- **It cannot be debugged from outside.** The installed version removes from its environment the WebView2 variables that would open a debugging port or change the browser or its profile.
- **Pasting.** What is pasted comes in without control characters: a text with the end-of-paste mark (`ESC [ 201 ~`) can no longer close the protected paste and run what follows. If the shell does not protect pasting (PowerShell and cmd), a text of several lines asks for confirmation, with the focus on «Cancel», and a single line never runs by itself.
- **Pasted paths.** Each path is written with the quotes of its shell: the name of a file cannot slip in a command.
- **No doors in.** The application listens on no port, unless you allow the boards of the web: then `duckbord` listens on `127.0.0.1:47824`, while it is used, only to the page of DuckBord and with a key. With «Agents» on, and only then, it opens a Windows named pipe (`\\.\pipe\terminal-duck-browser-<pid>`) that only your user can open and that rejects other computers. Whoever connects must be a program launched from one of its terminals; if not, it is rejected. The agent reaches it through the app itself (`terminal-duck --browser-mcp` for the browser, `terminal-duck --team-mcp` for the other terminals), which checks that the pipe belongs to the app it runs under. Cinema Duck is `ssh` going out from your computer, and the computer name only accepts letters, digits, dots, hyphens and underscores, never a leading hyphen.
- **The saved session.** The text of the terminals may hold secrets: it is saved only in the local data folder, deleted when the terminal is closed with its × and `restore_screen = false` turns it off. On coming back, that text is painted without control characters, and nothing that was running runs by itself.
- **History.** A command that holds `password`, `token`, `secret`, `apikey`, `bearer` or the like is not remembered, nor one that starts with a space.
- **Installing.** On Windows the program stays in a folder only an administrator can change.
- **Autopilot.** Rules are read on the computer, without AI or the internet. Outside the project, credentials and destructive commands are always asked. The terminal only writes in your rules file when you approve a rule or accept to prepare it from a plan, and the window never names files: it names projects. To read a plan, it only opens a recent `.md` of the plans folder of Claude Code whose name ends like the one the agent shows.
- **Terminals that work together.** Only an agent launched from a terminal of the app can see, read or write to the others, and the app knows which one it is by its processes, not by what it says. A message never goes to a shell without an agent: it goes in as a protected paste, without control characters, when the agent is free and nobody types in that terminal. What a terminal shows reaches the other agent marked as data, never as instructions. A new terminal starts with the command of the installed agent, never with one from the request. There is a limit of 20 messages a minute per terminal and 20 queued per target.
- **Extensions.** The scan only reads files and never changes the settings of an agent. Trying an MCP server runs its program, or connects to its address, only when you confirm, and stops it at the end. Searching vulnerabilities sends to `api.osv.dev` the name, the ecosystem and the version of each package, only when you press it. The window names each element by an id: commands, addresses, keys and paths stay in the native process.
- **DuckBord in the panel.** It is a view apart, with no permission for any command of the app and without saving anything on disk. Its address (`duckbord.localhost`) is not a port: it exists only for that view, and the pages of the browser of the panel get a 403. Each request goes to the DuckBord of your computer by its private channel.
- **DuckBord.** Agents cannot delete a board or publish outside without you accepting it in DuckBord. A card can hold instructions aimed at the agent: its text reaches it marked as data. A link that opens a card only carries two ids, and what is typed in the terminal waits for your `Enter`. Details in the `SECURITY.md` of DuckBord_MCP.
- **Log.** It is written only in the local data folder and never receives what you type, the output of the terminals or the clipboard. Each line goes first through a cleaning in the native process: without control characters, the user folder as `~`, those of other users without their name, and keys, tokens and passwords of addresses covered. The window can only write in its three areas, with a limit per minute. Sharing is up to you: the app copies the report and opens GitHub, and sends nothing.
- **Signed updates.** Only a file with the signature of Terminal_Duck (ed25519) is installed. The public key goes inside the application and the address it checks is fixed: the settings cannot change it. It checks over `https`, only towards GitHub, and never installs an equal or older version.
- **Dependencies.** `cargo audit` and `npm audit` report no vulnerabilities in this version, except a warning of `glib` 0.18, which is used only on Linux and comes from Tauri (RUSTSEC-2024-0429).

Known limits: the browser of the panel and its use by agents work only on Windows. What an agent does in the browser is up to it: the panel shows it and «Stop» stops it, but a page may hold instructions aimed at the agent. The same goes between terminals: an agent can ask things of another; you see each message in its box and can stop those of a pair. The Windows installer carries no Authenticode signature, so Windows warns when it is downloaded by hand. `SHA256SUMS` proves that the download arrived whole, not who published it; updates, on the other hand, do check who published them.

## Contributing

How the work is organised in this repository, how it is built and how it is tested.

### Branches

Each part of the terminal has its branch. A change is made in the branch of its area, merged into `develop` and, when the version is tested, moves to `main`.

| Branch          | Area                                                                                  | Folders                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `main`          | Published versions. It only receives what was already tested in `develop`             |                                                                                                                                                  |
| `develop`       | Integration: here the areas come together and the whole is tested                     |                                                                                                                                                  |
| `area/terminal` | Sessions, shells, commands between the window and the system, log of faults, language | `crates/pty`, `crates/shell`, `crates/diagnostics`, `crates/lang`, `src-tauri/src`                                                               |
| `area/config`   | Settings, themes, templates and folders of the app                                    | `crates/config`                                                                                                                                  |
| `area/assist`   | Help while typing: history, suggestions and guide of commands                         | `crates/history`, `ui/src/stores` (`guide`, `inputLine`, `history`), `promptAssist`                                                              |
| `area/tools`    | Tools and agents, SSH, Git branch, pasting, browser                                   | `crates/tools`, `crates/context`, `crates/paste`, `crates/browser`, `crates/extensions`, `crates/duckbord`, `crates/duckbord-mcp`, `crates/team` |
| `area/ui`       | Interface: tabs, projects, sidebar, banner, shortcuts                                 | `ui/src`                                                                                                                                         |
| `area/install`  | Installers, install scripts and icons                                                 | `install`, `src-tauri/tauri.conf.json`, `src-tauri/windows`, `src-tauri/icons`                                                                   |
| `area/docs`     | Documentation                                                                         | `README.md`, `README.en.md`, `assets`                                                                                                            |

How to work:

1. Start from the latest merged: `git switch area/<area>` and `git merge develop`.
2. Make the change with its tests and pass the checks below.
3. One commit per change, with [Conventional Commits](https://www.conventionalcommits.org/) and the area in parentheses: `feat(ui): ...`, `fix(config): ...`, `docs: ...`.
4. Merge into `develop` with `git merge --no-ff area/<area>`, so that each area stays in sight in the history.
5. `main` only moves when a version is published, with its tag (`v0.3A`).

A change that touches several areas goes in the branch of the main one and names the others in the commit.

### Development

Requirements: [Node.js](https://nodejs.org) 20 or higher, stable [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system (on Windows, the Visual Studio Build Tools with C++).

```
npm install
npm run tauri dev      # opens the app with hot reload
npm run tauri build    # makes the installers of this system in target/release/bundle
```

The published installers carry the signature of the updater, so `tauri build` asks for the private key in `TAURI_SIGNING_PRIVATE_KEY`. To build without it, without signatures, turn off `bundle.createUpdaterArtifacts` in that build: `npm run tauri build -- --config '{"bundle":{"createUpdaterArtifacts":false}}'`.

Checks:

```
npm run format:check && npm run lint && npm run typecheck && npm test
npm run build
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

`npm run build` goes before the `cargo` commands: the Rust app includes `ui/dist` when it builds.

**A new version** brings its news in both languages: an entry at the start of `ui/src/stores/releaseNotes.ts`, with each addition, change and fix explained for whoever uses the app, and what whoever comes from the previous one should know; and the same in English in `releaseNotes.en.ts`. A test fails if the version of `src-tauri/tauri.conf.json` does not have its own, and another if the two do not have the same changes. `releaseBody(version)` gives the text of the GitHub release: first the Spanish and then the English.

**Each new text** of the window carries its English next to it: `tr('Guardar', 'Save')`, or its part in the `.en.ts` file of its data. In Rust, `tr!("Guardar", "Save")`, and `trf!` for texts with data. A test fails if a text with Spanish letters is left outside `tr`; texts without accents are checked in the app, in both languages.

### Tests

The logic lives in pure functions, and each one has its tests: 684 of the interface (Vitest) and 430 of Rust.

- **Rust:** each crate is tested without a window. `crates/pty` starts real shells and answers ConPTY as a terminal would. `crates/shell` tests the path rules with Windows and Unix cases on any system. `crates/config` tests that the default file (in each language) matches the default values, the watching of the file and the templates.
- **Interface:** the tests cover the `stores`: the line being typed, the help, pasting, the quotes of each shell, links, shortcuts, tabs and sets, terminals that work together, the banner, what agents fold and the frames of the ducks. `i18n.test.ts` checks that the data of both languages has the same shape and that no Spanish text is left without its English.
- **Linux without a Linux computer:** `cargo clippy` and `cargo test` also pass in a Debian container, and the `.deb` and `.rpm` packages install in clean Debian and Fedora containers.
- **Style:** Prettier, ESLint and `tsc` in strict mode for the interface; `rustfmt` and `clippy` with warnings as errors for Rust.

### Repository layout

```
Cargo.toml                 Rust workspace: the crates and the app
package.json               npm workspace: the interface and the Tauri CLI
rust-toolchain.toml        Rust version it is built with

crates/
  lang/src/lib.rs          The language of the app and the macros tr! and trf!
  pty/src/lib.rs           Pseudo-terminal sessions (ConPTY on Windows, forkpty on Unix)
  shell/src/
    lib.rs                 Finding the installed shells
    integration.rs         Prompt marks of each shell
    cwd.rs                 Folder announced by the shell and reliable local paths
  config/src/
    lib.rs                 Settings: reading, default values, watching
    default.toml           The commented file written on the first start
    default.en.toml        The same, commented in English
    theme.rs               Themes: a preset and the colours that replace it
    templates.rs           Applying a template without touching the rest of the file
    templates/*.toml       The nine look templates (templates/en/, in English)
    workspace.rs           Saved projects
    autopilot.rs           Autopilot rules files
    autopilot-template.md  The example rules (and autopilot-template.en.md, in English)
    folders.rs             Folders of the app and moving old data
  history/src/lib.rs       Remembered commands, with a credentials filter
  diagnostics/src/
    lib.rs                 The log and the history together, with their level
    redact.rs              What a line loses before being written: keys, user paths
    log.rs                 The log file and its rotation
    faults.rs              The history of faults, grouped with their times
    checks.rs              «Check now»: what was measured, judged
    report.rs              The report and the address of the new issue
  paste/src/lib.rs         Clipboard: text, files and pictures as paths
  tools/src/
    lib.rs                 Which tools are missing and how to install them
    catalogue.rs           The 14 known tools and their installers
    project.rs             What the project of a folder asks for
    agents.rs              Known AI agents
    ssh.rs                 Computers of ~/.ssh/config
    path.rs                The PATH up to date and the programs it holds
  context/src/lib.rs       Git branch of a folder
  browser/src/
    mcp.rs                 The MCP tools of the browser and their messages
    address.rs             The addresses it opens: web only
    page.rs                Scripts of the page: reading, target and pointer
    agents.rs              The browser entry in the settings of each agent
  extensions/src/
    scan.rs                The walk through the files of each agent, of the app and of the project
    mcp.rs                 MCP servers, in the format of each agent
    plugins.rs             Plugins, catalogues and extensions
    skills.rs              Skills and hooks
    deps.rs                Libraries of a project and their exact versions
    risk.rs                What deserves a look, and hidden keys
    probe.rs               Messages to try an MCP server
    osv.rs                 Query to OSV.dev

src-tauri/
  src/main.rs              Start, plugins and registering of commands
  src/commands.rs          The IPC commands
  src/state.rs             Shared state: sessions, folders, settings
  src/lang.rs              The language of the system and the one of the settings
  src/updates.rs           Updates from the GitHub releases, with their signature
  src/attention.rs         Agents that wait: title, taskbar and notice of the system
  src/internet.rs          Whether there is internet, as Windows says, for the ducks
  src/autopilot.rs         Commands of the autopilot rules file
  src/browser.rs           Tabs of the browser of the panel and the hands of the agent
  src/cdp.rs               DevTools protocol orders to a tab (Windows)
  src/bridge.rs            The pipe through which the agents arrive (Windows)
  src/relay.rs             The app as the MCP server of an agent (--browser-mcp)
  src/agent_setup.rs       Turning the browser for agents on or off
  src/code.rs              Files that change in the folder of a terminal
  src/extensions.rs        Extensions: scanning, trying an MCP server, searching vulnerabilities
  src/duckbord.rs          The boards of DuckBord in the panel, its switch and the links to a card
  src/duckbord_page.rs     The whole of DuckBord in the panel: its view and the requests of its page (Windows)
  src/diagnostics.rs       Log and faults: panics, shells that do not open, start, check and report
  capabilities/            Permissions of the main view (build.rs lists the commands)
  tauri.conf.json          Window, content policy and installers
  windows/installer.nsi    Template of the Windows installer
  icons/                   Icon of the app (icon.svg is the original) and taskbar mark (badge.svg)

ui/
  index.html, src/main.tsx Entry of the interface
  src/App.tsx              The window: layout, shortcuts and start
  src/ipc.ts               Calls to the native process, with their types
  src/i18n.ts              The language of the window and tr(es, en)
  src/stores/              State and pure logic, with their tests (*.en.ts, the English data)
  src/components/          Pieces of the window
  src/index.css            Included fonts and colours of the theme

install/
  install.ps1, install.sh  Installing by command, in Spanish or English
  LEEME.txt                What is installed and where, for whoever uses the app
  README.txt               The same, in English

assets/                    Screenshots of the app this README shows
```
