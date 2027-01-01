/**
 * What each version brings, in English: the same versions, sections and
 * changes as `RELEASES`, in the same order, with the same kinds, shortcuts,
 * keys and topics (a test checks it).
 */

import type { Release } from './releaseNotes';

export const RELEASES_EN: Release[] = [
  {
    version: '0.3.0',
    summary:
      '0.3A turns Terminal_Duck into a good place to work with AI agents: it tells you when one asks you something or finishes, it can answer for you by your rules, it orders the work in projects and sets that come back just as you left them, and it adds a panel with the code the agent writes and a browser it can use itself. Here is every change, explained.',
    upgrade: [
      'Your settings, your projects and your history of commands are kept.',
      'The first time you open 0.3A, the terminal asks you the language: Spanish or English. «Language», in «Settings» of the sidebar, changes it any time.',
      '0.2A wrote select_with = "ctrl" in your config.toml, so you still select the command with Ctrl and the arrows. To select as in a chat, with Shift, change that line to select_with = "shift" (in [input]).',
      'The «Folders» menu (Ctrl+Shift+F) is gone. The paths of the folders of the app are in the help (?), in «Where it keeps its files».',
      '«Remote control» is now called Cinema Duck: it is the same SSH menu, with the screen of a cinema as its icon.',
      'F2 now changes the name of the terminal and no longer reaches the shell. PowerShell 7 uses it to change the view of its predictions: if you use it, choose another key in the list of shortcuts (F1).',
    ],
    sections: [
      {
        title: 'Notices of the AI agents',
        changes: [
          {
            kind: 'added',
            title: 'A rubber duck tells you when an agent asks you something',
            text: 'An agent stops until you answer when it asks for permission (to edit a file, to run a command), when its plan waits for your approval and when it asks you a question with options. Now a rubber duck squeaks: three short squeaks, once per question, that you hear even with music on. It does not squeak if you are looking at that terminal. Claude Code is recognised in the three cases; Codex, Gemini CLI, OpenCode and GitHub Copilot CLI, by their requests for permission.',
            config: '[notifications]\nsound = true\nvolume = 0.5',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'A yellow number on the tab, the project and the taskbar',
            text: 'The agent that waits for your answer shows a yellow number on its tab, on its project in the sidebar and in the title of the window. On Windows, a yellow ball with the number shows over the icon of the taskbar, and the button lights up if the window is not the one you use. The number goes away when you answer, when you go into the tab of the agent or with a click or a key in it.',
            config: '[notifications]\nbadge = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'A notice of the system with what the agent asks for',
            text: 'If the window is covered, minimised or on another screen, the system shows a notice with the request: «Claude Code waits for your permission: edit styles/site.css», «Claude Code waits for you to approve its plan» or the question it asks. If the Windows notices are off it does not show, and everything else stays the same.',
            config: '[notifications]\nsystem = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: '«:D» when an agent finishes its work',
            text: 'If an agent worked at least 2 seconds and is left waiting for your next message, the terminal tells you with the same duck, but shows «:D» instead of the number: so you know it is done and asks for nothing. It waits 1.5 s in case the agent was only between two steps, and a question always goes before the «:D». With the window covered, the system tells you: «Claude Code finished».',
            config: '[notifications]\ndone = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: '«:(» and a duck under the storm when something fails',
            text: 'If a command that took more than a second ends with an error code (npm run build, cargo test…) or the work of an agent ends in an error of the API, the terminal tells you with the same duck and shows a red «:(» instead of the number. The duck of the tab stays under a storm cloud that rains on it, wet and with its eye red, until you look at that terminal. A command you stop with Ctrl+C does not count. PowerShell, bash, zsh and fish say how each command ended; cmd cannot.',
            config: '[notifications]\nfailed = true',
            topic: 'agents',
          },
          {
            kind: 'fixed',
            title: 'The duck works again with Claude Code 2.1.358',
            text: 'Claude Code stopped showing «esc to interrupt» while it works, and its tab was left without a duck and without «:D» at the end. Now the terminal recognises it by its line of work, the one with the verb ending in «…» and the time: «✻ Fiddle-faddling… (54m 15s)».',
            topic: 'working',
          },
          {
            kind: 'added',
            title: 'It tells you the same with the window in the background, all session long',
            text: 'The terminal asks WebView2 not to slow down its clocks when the window is covered or minimised, and asks Windows whether the window is the one you use. Each squeak opens its own audio and closes it when done, so it does not go mute if you change speakers. So it tells you the same in the first hour as in the tenth.',
          },
        ],
      },
      {
        title: 'Autopilot',
        changes: [
          {
            kind: 'added',
            title: 'It answers permissions for you, by your rules',
            text: 'It turns on in each terminal with its button of the bottom bar. The first time you choose a .md file or create an example one, with three sections: «Allow», «Deny» and «Ask». A «Deny» rule always wins; what your rules do not cover is asked to you in a panel, which offers you the rule. What is outside the folder of the project, credentials and destructive commands (rm -rf, git push --force…) are always asked to you. «Log» shows each decision. For now it answers Claude Code.',
            shortcuts: ['autopilot'],
            topic: 'autopilot',
          },
          {
            kind: 'added',
            title: 'From the plan to the pilot',
            text: 'If you plan with Claude Code (its plan mode, Shift+Tab) in a project without rules, the terminal offers to prepare them while you plan. The permissions you answer are written down as rules, and when the plan waits for your approval the files of the project it names and its build or test commands are added. Then you choose: «Use these rules», «Use a file of mine…» or «No pilot». You approve the plan: the pilot never answers it.',
            config: '[autopilot]\nsuggest_on_plan = true',
            topic: 'autopilot',
          },
          {
            kind: 'added',
            title: 'A robot duck while the pilot is on',
            text: 'With an antenna and a red light, a visor that shines and a metal body. It shows on the tab of the terminal, on its button of the bottom bar and in the bar of the pilot. When it is off, the button shows a paper plane.',
            topic: 'autopilot',
          },
        ],
      },
      {
        title: 'The duck of each terminal',
        changes: [
          {
            kind: 'added',
            title: 'A small duck says what each terminal does',
            text: 'On each tab and on each row of the sidebar, even if you are not looking at it. It swims while the terminal works; it looks at a yellow «?», which blinks, while an agent waits for your answer; it celebrates with sparkles when an agent finishes and you have not seen it yet; it gets bored when its shell has nothing to do, and it sleeps, with a «z», when nothing has happened for long. With an agent, it swims while it thinks or uses its tools. A folded group shows a single duck: the most urgent one.',
            topic: 'working',
          },
          {
            kind: 'added',
            title: 'A duck that looks for the connection and one that gets bored',
            text: 'With no internet, the duck looks around while the bars of the signal try to fill up and go out, in the terminals with an agent and in those that do nothing. Windows says it, by the check it already runs: the app sends nothing to find out. A terminal at its prompt, with no agent, gets bored after 10 seconds without keys or output: it half closes its eye, lets out a «...» and yawns; after 5 minutes it falls asleep.',
            topic: 'working',
          },
          {
            kind: 'added',
            title: 'The duck works as an engineer while something installs',
            text: 'With an orange hard hat and a spanner that throws sparks, in the bottom bar and on the tab. It shows with the package managers when they install or update (winget install, npm install, pip install, cargo install, apt-get install, brew install…), with an install script passed to a shell and in the tabs «Install» opens.',
            topic: 'working',
          },
        ],
      },
      {
        title: 'Projects, sets and session',
        changes: [
          {
            kind: 'added',
            title: 'The app comes back as you closed it',
            text: 'The same tabs, in the same order and in their groups, with the same tab in sight and the same split view. Each terminal starts in its folder and shows, dimmed, the text it had (up to 5000 lines). What was running does not run by itself: it is left written in the prompt and Enter launches it again. Each terminal starts when you go into its tab, and the session is saved every 30 seconds and on closing. That text may carry secrets: it is saved only on this computer and deleted when the terminal is closed with its ×.',
            config: '[session]\nrestore_screen = true',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Each agent goes back to its conversation',
            text: 'When you go into its tab, Claude Code takes up its same conversation again (claude --resume), Codex the last one of its folder (codex resume --last), Gemini CLI the last one (gemini --resume latest), OpenCode continues (opencode --continue) and GitHub Copilot CLI opens its list to choose. Two Claude Code of the same project each go back to their own; if it is not known which is which, the list of the agent opens instead of guessing.',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Sets: several terminals of a project, together',
            text: 'For example, an agent and the server it tests. Ctrl+click chooses terminals in the sidebar or in the tabs, and Shift+click chooses a stretch; with two or more, «Create set». The terminals keep running: they do not restart. The + of the set opens another terminal in it, each terminal can be moved to another set, and the × removes it without closing anything. Sets hang from their project and come back when the app opens.',
            shortcuts: ['next-project', 'previous-project'],
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'A new set in one click, with the name you want',
            text: 'A project can have as many sets as you want. The new set button, in the row of the project, makes one at once with a terminal and lets you type its name. A double click or F2 on the row of a set renames it.',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'A new set, ready for its agents',
            text: 'When you make a set, «Agents» turns on if it was off: its agents have the browser and the other terminals from their next session, and so does «Agents and other terminals» of DuckBord, for your boards. A notice says which agent got what. agent_tools = false, in [sets], prevents it.',
            config: 'agent_tools = false',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Each terminal starts right in its folder',
            text: 'Those of General, in the start folder, which you choose in the sidebar («Start folder») or with start_folder. Those of a project, in its folder or in another one you choose for it with the folder button of its row. A terminal of a project never starts in your user folder: if the folder of the project no longer exists, it says so.',
            config: "start_folder = 'C:\\projects'",
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'On closing, it only asks if needed',
            text: 'The session saves the folder of each terminal, so the app closes without asking. Only if the session cannot be written, and some terminal is in another folder than the one it would start in, it asks «Save the folders for next time?».',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Sets in General too',
            text: 'The terminals that are not of a project also come together in sets: choose them with Ctrl+click and press «Create set», or use the new set button of the row of General. Its name is saved, and its terminals come back to it when the app opens.',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Cards in the sidebar and lists that scroll',
            text: 'Each terminal is a card, and those of a set form a single one, divided in parts with the colour of their agent. With many terminals or projects, the sidebar and the tab bar scroll with the wheel or with a thin bar that takes no room; the edge where more are left fades out and the open terminal always stays in sight.',
            topic: 'projects',
          },
        ],
      },
      {
        title: 'Tabs',
        changes: [
          {
            kind: 'added',
            title: 'Tabs are called after what they do',
            text: 'With an agent, the task the agent itself gives the terminal (Claude Code sums it up in a few words: «Fix the login»); with a command at work, the command («npm run dev»); at the prompt, the name of the shell. The title template of [tabs] chooses how it is written, with the gaps {task}, {agent}, {command} and {shell} (or their Spanish names). With "{shell}", they are called as before.',
            config: '[tabs]\ntitle = "{agent}: {task}"',
            topic: 'window',
          },
          {
            kind: 'added',
            title: 'Give each terminal the name you want',
            text: 'F2 changes the one of the terminal in use; also a double click on its tab or on its row, or the pencil of the row. Enter saves it, Esc leaves it as it was, and an empty name goes back to the automatic one. The name you choose wins: it no longer changes with what it does, and it is saved with its project.',
            shortcuts: ['rename-tab'],
            topic: 'window',
          },
          {
            kind: 'added',
            title: 'The folder of each terminal, on its tab',
            text: 'After the name: «PowerShell · ui/src». Inside its project it is written from the project; with an agent, it is the folder of the agent. It changes with each cd, and if it does not fit it is cut from the start.',
            config: '[tabs]\nshow_folder = true',
            topic: 'window',
          },
          {
            kind: 'added',
            title: 'The colour of the open agent',
            text: 'While an agent is open, its tab and its row carry its colour in a soft tone: Claude Code terracotta, Codex green, Gemini CLI blue, OpenCode cyan and GitHub Copilot CLI purple. It shows when it opens and goes away when you leave it.',
            topic: 'window',
          },
          {
            kind: 'changed',
            title: '4 tabs in sight on a laptop, 5 on a desktop',
            text: 'The tab bar shows 4 at once on a laptop screen and 5 on a desktop one, of 1600 px or more. With more, those fill the row with a good width and the others are reached by scrolling it; the tab in use always stays in sight.',
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'No split view button',
            text: 'The tab bar no longer has the split view button, and its room is for the tabs. The split view stays with Ctrl+Shift+D.',
            topic: 'window',
          },
          {
            kind: 'changed',
            title: 'Cinema Duck, paused',
            text: 'Cinema Duck is to become an app of its own. Meanwhile, its button shows greyed, with its whole name, its shortcut does nothing and the app does not read your SSH settings.',
            topic: 'place',
          },
          {
            kind: 'changed',
            title: '«Start folder», clearer',
            text: '«Default folder» is now called «Start folder» and shows the folder chosen (~ is your user folder). Its menu says what it chooses: where the new terminals of General open and, apart, whether the app asks on closing whether to keep the folder each terminal was left in.',
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'No «Customise»',
            text: '«Settings», in the sidebar, no longer has «Customise». The settings file opens with its shortcut.',
            shortcuts: ['open-config'],
            topic: 'look',
          },
          {
            kind: 'added',
            title: 'Drag the tabs to put them in order',
            text: 'Drag a tab, or a terminal in the sidebar, to move it within its project, its set or General. A line marks where it lands, Escape leaves it where it was, and both bars show the same order, which comes back when the app opens. With the keyboard, Ctrl+Shift+PageUp and Ctrl+Shift+PageDown move the terminal in use.',
            shortcuts: ['move-tab-left', 'move-tab-right'],
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'With many tabs, nothing piles up',
            text: 'The duck, the pilot, the notices and the marks of team work never shrink: the name and the folder are cut first, and if they do not fit, the row scrolls. With many tabs, the folder shows only on the tab in use and one partner mark is left per tab; with very many, the × of the others shows under the pointer.',
            topic: 'projects',
          },
        ],
      },
      {
        title: 'Typing commands',
        changes: [
          {
            kind: 'changed',
            title: 'Select the command as in a chat',
            text: 'Hold Shift and move with the arrows (with Ctrl+Shift, by words), or drag with the mouse. Delete or Backspace delete the selection, and typing over it replaces it. Out of the factory you now select with Shift, and Ctrl+arrow jumps by words again. If you come from 0.2A, your file stays with "ctrl" until you change it.',
            config: '[input]\nselect_with = "shift"',
            topic: 'typing',
          },
          {
            kind: 'added',
            title: 'Select and delete in the message to Claude Code',
            text: 'In the message you write to Claude Code you select the same way: Shift and the arrows, or the mouse. Claude Code has no selection that can be deleted, so the terminal keeps track of its cursor, counts the characters and deletes exactly those; if the cursor does not go where it should, it deletes nothing.',
            topic: 'typing',
          },
          {
            kind: 'added',
            title: 'It offers to install the tool of the command you type',
            text: 'When you type a command of a missing tool (cargo, python, rg…), the help line says so and offers to install it. Nothing installs without your click, and the install shows in its tab.',
            shortcuts: ['apply-fix'],
            topic: 'typing',
          },
        ],
      },
      {
        title: 'Agents and Claude Code',
        changes: [
          {
            kind: 'changed',
            title: 'Claude Code opens its classic view',
            text: 'So the conversation stays in the history of the terminal: the bar goes through it, and selection, links and notices work on it. Its full-screen view, the one Claude Code chooses by default, leaves no history. What that other view gives is lost: drawing without flicker and the mouse inside Claude Code. If you choose the view with CLAUDE_CODE_NO_FLICKER in your environment, yours wins.',
            config: '[claude_code]\nclassic_view = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'No gap under the box of an agent',
            text: 'When what is under the box gets shorter (the / menu closes, you answer a question, the task list goes away), the box stays at the bottom instead of leaving a black gap. New output takes the view to the end, and if you go up with the wheel, the view does not move until you go back down.',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'What Claude Code folds opens with a click',
            text: "«… +70 lines» or «(ctrl+o to expand)» show everything folded; «↑ 66 more lines», under a change that asks for permission, shows the rest of the change. From the keyboard, the same shortcut does both. What you see is Claude's, whole: the terminal only presses its keys for you.",
            shortcuts: ['show-folded'],
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'A scrollbar of its own over the history',
            text: 'The same one as the lists: it is there whenever the terminal has history, faint, and it stands out under the mouse and while you read. Dragging it goes through the history, and a click above or below moves one screen. A full-screen program has no history: there it does not show.',
            topic: 'window',
          },
        ],
      },
      {
        title: 'Side panel: code, browser and DuckBord',
        changes: [
          {
            kind: 'changed',
            title: 'The code, as in an editor',
            text: 'The «Code» tab of the panel takes the dark grey of an editor, made from the colours of the look, and the code gets its monospaced letter back (Consolas on Windows). Each file takes the colours of its language, with the palette of the look; the line numbers stay still while you scroll sideways, and a bar by them marks what changed. At the top: the language and the lines, «Go to change», «Wrap» long lines and «Copy» the file.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'The code the agent writes, in sight',
            text: 'A panel to the right of the terminals shows the files that change in the folder of the terminal in use, the last one on top, with their lines numbered and the ones that changed highlighted. It skips .git, node_modules and the build folders, and does not show files of more than 512 KB nor those that are not text. Its edge drags.',
            shortcuts: ['toggle-side-panel'],
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'A browser inside the app',
            text: 'In the «Browser» tab of the panel, the + opens a tab: type an address or what you want to search. It uses the engine of Edge with a separate profile, without your accounts, cookies or passwords, which empties when the app closes. It only opens http and https pages and downloads no files. For now, only on Windows.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'The browser, as a tool of your agents',
            text: 'With «Agents», in «Settings › Extensions» of the sidebar, the terminal adds the browser as an MCP server (terminal-duck-browser) to Claude Code, Gemini CLI, OpenCode and GitHub Copilot CLI, if they are installed. When an agent opens a page, you see its tab with its colour, what it does and its pointer moving to each click. «Stop» takes the tab away from it. When it is turned off, it is taken out of each agent.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'Terminals that work together',
            text: 'With «Agents» on, all five agents, Codex included, get the terminal-duck MCP server: they see the other terminals (terminals_list), read what they show (terminal_read), send messages to their agents (terminal_send) and open another terminal with a task (terminal_open), whatever their set or their agent. A message is typed in the box of the other agent when it is free and nobody types in it. A duck with a letter flies from one tab to the other, and while they work together, their tabs show it; pressing that mark stops their messages.',
            topic: 'team',
          },
          {
            kind: 'added',
            title: 'Extensions: what you installed from third parties, checked',
            text: '«Extensions», in «Settings» of the sidebar, gathers the MCP servers, plugins, skills, commands and hooks of your agents, what you added to the app and the libraries of the project, with what deserves a look: keys written in files, packages without a fixed version, commands that run by themselves. «Try» starts an MCP server and asks it for its tools, only if you confirm; «Search vulnerabilities» asks OSV.dev, only when you press it. It never changes the settings of an agent.',
            topic: 'extensions',
          },
          {
            kind: 'added',
            title: 'DuckBord in the panel, for you and for your agents',
            text: 'The «DuckBord» tab of the panel shows your boards of DuckBord, those of the app and those of the web, linked to each project. They connect by themselves when the terminal opens, and the panel goes back to the board you left. With «Agents and other terminals», your agents read and change them through MCP, and the duckbord command works in any terminal. The installer brings the duckbord program next to Terminal_Duck.',
            topic: 'duckbord',
          },
          {
            kind: 'added',
            title: 'A browser in the background for the agents',
            text: 'With BrowserSkynnet installed (a separate program), «Agents» also gives all five agents a browser without a window: they work in it without moving your mouse. In «Browser», the «Background» page shows what each one does, live, and you can stop it.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'The tools of the agents, on from the start',
            text: 'The first time you open the app, it turns on «Agents» (the browser, the other terminals and BrowserSkynnet) and «Agents and other terminals» of DuckBord, except the ones you already touched. A notice says which agent got what. If you turn one off, it does not come back on.',
            topic: 'panel',
          },
          {
            kind: 'changed',
            title: 'Three tabs in the panel',
            text: 'The panel now has «Code», «Browser» and «DuckBord». The tabs of the browser and its + are in a row inside «Browser», next to «Background». Extensions moved to «Settings», in the sidebar, with the «Agents» switch at its top, in «For your agents».',
            topic: 'panel',
          },
        ],
      },
      {
        title: 'Tools and Cinema Duck',
        changes: [
          {
            kind: 'changed',
            title: 'The terminal knows 14 tools',
            text: 'Before, only Node.js and Docker. Now: Git, Node.js, Python, Docker and GitHub CLI; Rust, Go, Java (JDK) and .NET SDK; PowerShell 7 and WSL (on Windows), ripgrep, fzf and jq. The missing ones show in a bar under the tabs, and «Install» opens a tab with the command of winget, apt, dnf, pacman or Homebrew. WSL counts as installed only with a distribution, and the shortcut to the Microsoft Store does not count as Python.',
            topic: 'tools',
          },
          {
            kind: 'added',
            title: 'It offers what your project asks for',
            text: 'By the names of its files: package.json asks for Node.js, Cargo.toml Rust, pyproject.toml Python, go.mod Go, a Dockerfile Docker… Also what the AI agents need: Node.js and, on Windows, Git. Only file names are read, never their content. «Not now» stays quiet until you close the terminal.',
            topic: 'tools',
          },
          {
            kind: 'changed',
            title: '«Remote control» is now Cinema Duck',
            text: 'The same menu to open a terminal on another computer by SSH, with your computers of ~/.ssh/config, and its icon is now the screen of a cinema. The connection always goes out from your computer: the terminal opens no port.',
            shortcuts: ['remote-menu'],
            topic: 'place',
          },
        ],
      },
      {
        title: 'Window and look',
        changes: [
          {
            kind: 'changed',
            title: 'Thinner bars that say less in narrow windows',
            text: 'The bar under each terminal and the tools bar write smaller (13 px with the default letter), and their buttons go from their whole name to a short one and then to their icon: «Autopilot», «Pilot», the plane. «Missing 8 tools on this computer» becomes «Missing 8».',
            topic: 'window',
          },
          {
            kind: 'changed',
            title: 'One letter in the whole app',
            text: 'Bars, tabs, panels, menus, the help, this news, Extensions and the dialogs write with the same letter: that of the template in use, the same as in the terminal. Out of the factory it is the pixel Unifont.',
            shortcuts: ['templates-menu'],
            topic: 'look',
          },
          {
            kind: 'changed',
            title: 'Pixel icons',
            text: 'The icons of the sidebar, the tabs, the bottom bar, the panel and the browser are drawn dot by dot, like the duck and the letter of the terminal, and a little smaller than the letter around them. Each dot takes whole pixels of your screen, at any scale, so that they look sharp. The pointer of the agent that browses in the background is pixel art too.',
            topic: 'look',
          },
          {
            kind: 'changed',
            title: 'A more compact sidebar, with «Settings» in one button',
            text: 'The sidebar writes with a smaller letter (14 px with the default letter), with lower rows and cards, so that more terminals fit. Templates, default shell, language, start folder, shortcuts, extensions and updates are in «Settings», at the foot of the bar.',
            topic: 'look',
          },
          {
            kind: 'changed',
            title: 'Pasted pictures go on their own and pile up',
            text: 'The thumbnail of a pasted picture goes on its own after 5 seconds, or sooner with its ×. If you paste several, they pile up like cards: under the pointer they open and stay while it is on them, and «Close all» takes them away at once.',
            topic: 'files',
          },
          {
            kind: 'changed',
            title: 'The duck of the icon, in one piece',
            text: 'Before, it was three pieces with their own light and the joins showed. Now it is a single outline with one light, and the wing is a shading. The icon, the installer and the marks of the taskbar were made again from it.',
          },
        ],
      },
      {
        title: 'Help, shortcuts and settings',
        changes: [
          {
            kind: 'added',
            title: 'Every shortcut can be changed',
            text: 'In the list of shortcuts, «Change» next to one and press the new combination. The terminal does not let you save one that another shortcut already uses, and tells you if the shell or the agents use it. It is saved in [shortcuts]; «Reset» goes back to the factory one. The buttons and the guide always show your combination.',
            shortcuts: ['help'],
            config: '[shortcuts]\ntoggle-sidebar = "Ctrl+Alt+B"',
            topic: 'what',
          },
          {
            kind: 'added',
            title: 'Terminal_Duck in Spanish and in English',
            text: 'The whole app speaks both languages: the window, the help, this news, the notices, the help line and the messages. The first time it asks which, and «Language», in the sidebar, changes it at once, without restarting. The comments of config.toml, the look templates and new rules files come in the chosen language, and the autopilot reads rules in both.',
            config: 'language = "en"',
            topic: 'what',
          },
          {
            kind: 'added',
            title: 'The first time, you choose the shell',
            text: 'With more than one shell installed, the terminal asks which one to open by default and writes your answer in the settings file. «Default shell», in the sidebar, changes it any time.',
            topic: 'what',
          },
          {
            kind: 'changed',
            title: 'The app changes only one line of config.toml',
            text: 'Choosing the default shell, the start folder or a shortcut from the window changes that line and leaves your comments and the rest untouched.',
            shortcuts: ['open-config'],
          },
          {
            kind: 'added',
            title: 'The help ? tells everything, with the commands of your skills and MCP',
            text: 'The guide has new topics for the window, where it keeps its files and the log. The topic «Skill and MCP commands» puts together, agent by agent, what you type to use your skills, your commands and your MCP servers (/deploy, /plugin:skill, $pdf), with a search box and «Copy».',
            topic: 'commands',
          },
          {
            kind: 'added',
            title: 'Log and faults',
            text: 'The terminal writes down its faults and what is slow in a log that does not leave your computer, and a red dot on ? tells about new ones. In the help, «Log and faults» shows them, «Check now» checks the app, and «Report» copies the report and opens an issue on GitHub for you to send. It never writes down what you type or what the terminals show, and it covers keys and your user name.',
            config: '[log]\nlevel = "info"',
            topic: 'log',
          },
          {
            kind: 'added',
            title: "What's new, when a new version opens",
            text: "This window. It shows once, the first time you open a new version, and explains each change. To see it again, in the help (?), «What's new».",
          },
          {
            kind: 'added',
            title: '«Updates», in «Settings»',
            text: 'It shows the installed version, whether there is a new one and how its download goes. «Check now» looks at once, and «Look automatically» can be turned off right there. The icon with the blue dot shows as soon as the new version exists, not only once it is downloaded.',
            topic: 'updates',
          },
        ],
      },
      {
        title: 'Fixes',
        changes: [
          {
            kind: 'fixed',
            title: 'A command pasted with its Enter counts as run',
            text: 'A text pasted together with its Enter ran in the shell, but the terminal did not notice that a command had started, so an agent opened that way was not recognised: no duck and no notices. Now it counts the same as if you had typed it and pressed Enter.',
          },
          {
            kind: 'fixed',
            title: 'Shortcuts work with any keyboard layout',
            text: 'With Ctrl, Alt or Meta held, the terminal reads the physical key. In a layout that turns Alt+B into a sign, the shortcut is still Alt+B.',
          },
          {
            kind: 'fixed',
            title: 'The list of shortcuts scrolls in a low window',
            text: 'In a window of little height, the F1 list did not fit and the last shortcuts were left out. Now it scrolls, and a shortcut with several combinations shows each one.',
            shortcuts: ['help'],
          },
        ],
      },
    ],
  },
];
