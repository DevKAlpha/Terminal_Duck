/**
 * The help of the app in English: the same topics, in the same order, with
 * the same shortcuts, keys and commands as `HELP_TOPICS` (a test checks it).
 */

import type { HelpTopic } from './helpTopics';

export const HELP_TOPICS_EN: HelpTopic[] = [
  {
    id: 'what',
    title: 'What it is',
    summary:
      'A desktop terminal to work with the shells of your computer, with Git and with AI agents. It explains what you type while you type it.',
    items: [
      {
        text: 'It opens the shells you already have: PowerShell, cmd, Git Bash, WSL, bash, zsh or fish. It brings no shell of its own.',
      },
      { text: 'Each tab is a session: a shell or an AI agent.' },
      {
        text: 'Made also for beginners: it warns about commands of another system, typos and commands that are easy to regret.',
      },
      {
        text: 'It works on Windows and on Linux. Its settings are a text file you can read and edit.',
      },
      {
        text: 'It speaks Spanish and English. The first time it asks which, and «Language», in «Settings» of the sidebar, changes it at once, without restarting. The comments of the settings file, the templates and the new rules follow the chosen language; language, at the top of the file, keeps it.',
      },
    ],
  },
  {
    id: 'projects',
    title: 'Projects, sets and tabs',
    summary:
      'A project is a folder with its terminals. A set puts together the terminals you choose, of a project or of General, for example an agent and the server it tests.',
    items: [
      {
        text: 'Create a project with the + of the sidebar: it asks for the folder.',
        shortcuts: ['new-project'],
      },
      {
        text: 'Open a new terminal with the + of the tab bar. The key opens it with the default shell, without asking.',
        shortcuts: ['new-tab'],
      },
      {
        text: 'Go to the next or previous terminal of the project, or to 1 to 9.',
        shortcuts: ['next-tab', 'previous-tab', 'go-to-tab'],
      },
      {
        text: 'Drag a tab, or a terminal in the sidebar, to move it within its project, its set or General. Both bars show the same order, which is saved with the session. With the keyboard, the terminal in use moves one place to the left or to the right.',
        shortcuts: ['move-tab-left', 'move-tab-right'],
      },
      { text: 'Close the terminal in use.', shortcuts: ['close-tab'] },
      {
        text: 'With many terminals or projects, the sidebar and the tab bar scroll with the mouse wheel. The edge where more are left fades out. The tab bar shows 4 at once on a laptop and 5 on a desktop (a screen of 1600 px or more): with more, those fill the row and the others are reached by scrolling it. With several, the folder shows only on the tab in use, and in a narrow window the × of the others shows under the pointer: the ducks and the marks never pile up.',
      },
      {
        text: 'The new terminal menu lets you choose the shell or the AI agent.',
        shortcuts: ['new-tab-menu'],
      },
      {
        text: 'The first time, the terminal asks which shell to open by default. «Default shell», in «Settings» of the sidebar, changes it any time.',
      },
      {
        text: 'A project, and General too, can have as many sets as you want. The new set button, in its row, makes one at once with a terminal and lets you type its name. Rename any set with a double click or F2 on its row.',
      },
      {
        text: 'To create a set, choose several terminals of a project, or of General, with Ctrl+click (one more) or Shift+click (all the ones in between), in the sidebar or in the tabs, and press «Create set». Its terminals start where the others of their group do.',
      },
      {
        text: 'A new set turns «Agents» on if it was off: its agents have the browser and the other terminals from their next session, and so does «Agents and other terminals» of DuckBord, for your boards. A notice says which agent got what. agent_tools = false, in [sets] of the settings file, prevents it.',
      },
      {
        text: 'The button of each terminal in the sidebar moves it to another set of its group, or takes it out of its own, without restarting it.',
      },
      {
        text: 'A terminal without a name of yours is called after what it does: the task of its agent (Claude Code sums it up), the command at work or its shell. title, in [tabs] of the settings file, changes how, with {task}, {agent}, {command} and {shell}. Change the name as you like: double click on its tab or on its row, the pencil of its row, or the key for the terminal in use. Your name wins; empty, the one of what it does comes back.',
        shortcuts: ['rename-tab'],
      },
      {
        text: 'While an AI agent is open in a terminal, its tab and its row take the colour of the agent: Claude Code terracotta, Codex green, Gemini CLI blue, OpenCode cyan and GitHub Copilot CLI purple. A shell or a command of the system does not change colour.',
      },
      {
        text: 'In the sidebar, each terminal is a card. Those of a set form a single card, divided in parts, each with the colour of its agent.',
      },
      {
        text: 'Each tab says which folder it works in, after its name: inside its project, from the project («PowerShell · ui/src»). show_folder = false, in [tabs] of the settings file, takes it away.',
      },
      {
        text: 'Changing project or set stops nothing: what runs in the others keeps running.',
        shortcuts: ['next-project', 'previous-project'],
      },
      {
        text: 'When the app opens again, everything is back as it was: the tabs, in their order and their groups, the one in sight and the split view. Each terminal starts when you go into its tab, in the folder it was in, with its earlier text dimmed above.',
      },
      {
        text: 'What was running does not run by itself: it is left written in the prompt, and Enter runs it again. An SSH connection is left written: Enter connects again. Each AI agent goes back to its conversation; a half-done task goes on if you write «continue» to it.',
      },
      {
        text: 'How each agent comes back: claude --resume with its conversation, codex resume --last, gemini --resume latest, opencode --continue and copilot --resume. If there are several of the same agent in the folder and it is not known which is which, it opens the list of the agent instead of guessing.',
      },
      {
        text: 'The session is saved every 30 seconds and when the window closes. Up to 5000 lines of the text of each shell come back; the processes do not.',
      },
      {
        text: 'The saved text may hold secrets: it stays only on this computer and is deleted when the terminal is closed with its ×. restore_screen = false, in [session] of the settings file, turns it off.',
      },
      {
        text: '«Start folder», in «Settings» of the sidebar, chooses the folder where the new terminals of General open, with no need to type cd. The row shows the one chosen; ~ is your user folder. The folder button of the row of a project chooses where its own start.',
      },
      {
        text: 'When the app closes, the session saves the folder of each terminal. Only if it cannot be saved, and some terminal is in another folder, the app asks whether to save that folder for next time. «Do not ask again» turns it off; «Start folder», in its part «On closing the app», turns it on again.',
      },
    ],
  },
  {
    id: 'window',
    title: 'Window and split view',
    summary:
      'The projects bar, the terminal and a second terminal next to it: you decide how much room each one takes.',
    items: [
      {
        text: 'Hide the sidebar to give the whole width to the terminal. Drag its right edge to make it wider or narrower.',
        shortcuts: ['toggle-sidebar'],
      },
      {
        text: 'The split view puts two terminals of the project side by side; if there is only one, it opens another. Drag the line in the middle to share the room: no half goes below 20 %.',
        shortcuts: ['toggle-split'],
      },
      {
        text: 'A click on a half gives it the keyboard, and a coloured line on top marks which one has it. Choosing another tab puts it in that half.',
        shortcuts: ['other-half'],
      },
      {
        text: 'Gives more room to the right half or to the left one.',
        shortcuts: ['grow-left', 'grow-right'],
      },
      {
        text: 'The dividers also move with the keyboard: Tab takes the focus to one and the arrows move it.',
      },
      {
        text: 'Each half has its bar of folder and branch. The narrower it is, the less its buttons say: «Autopilot» becomes «Pilot» and then its icon.',
      },
      {
        text: 'The scrollbar shows whenever the terminal has history, and stands out more under the mouse. Drag it to go through it; a click above or below moves one screen. A full-screen program (an editor) has no history: there it does not show.',
      },
      {
        text: 'The split view belongs to each project. The one in sight comes back when the app opens, and the sizes you choose are remembered.',
      },
    ],
  },
  {
    id: 'typing',
    title: 'While you type',
    summary:
      'The terminal reads the command you type, without sending it anywhere, and helps you with it.',
    items: [
      {
        text: 'It suggests in grey an earlier command that starts the same; the → arrow also accepts it. Where PowerShell or fish draw their own suggestion, Tab also accepts it. With nothing in grey, Tab is still the completion of the shell.',
        shortcuts: ['accept-suggestion'],
      },
      {
        text: 'The help line, in the bottom bar, says what the command does, whether it belongs to another system (cls on Linux offers clear), whether it works differently here (ls -la in PowerShell offers ls -Force), whether it looks like a typo (gti offers git), whether it is easy to regret (rm -rf, git push --force) or whether the program is not installed.',
      },
      {
        text: 'The warning does not stop the command from running. At the first prompt of each terminal, the line shows a tip.',
      },
      {
        text: 'When the line offers a change, it applies it without deleting what you typed.',
        shortcuts: ['apply-fix'],
      },
      {
        text: 'As in a chat: Shift and the arrows select part of the command (Ctrl+Shift, by words), Delete or Backspace delete it and typing over it replaces it. What you select with the mouse, too.',
      },
      {
        text: 'select_with = "ctrl", in [input] of the settings file, selects with Ctrl and the arrows again. In Claude Code, Shift always selects.',
      },
      { text: 'Copies the selection.', shortcuts: ['copy'] },
      {
        text: 'It remembers your commands in a text file. It does not keep the ones that seem to carry a password or a token, nor the ones that start with a space, nor what you type inside a program. To forget them all, delete that file.',
      },
      {
        text: 'In [input] of the settings file: history_size = 0 turns the memory off, suggestions = false hides the suggestions and hints = false takes the help line away.',
      },
      {
        text: 'It works in PowerShell, cmd, Git Bash, bash, zsh, fish and WSL. Inside another program (an editor, an AI agent) every key goes to the program unchanged.',
      },
    ],
  },
  {
    id: 'working',
    title: 'While a command works',
    summary: 'A command that takes long leaves the screen still, and a still screen looks frozen.',
    items: [
      {
        text: 'If a command is still running after a second, a duck swims in the bottom bar with a word of what it does (Paddling, Splashing, Diving…) and the time it has taken.',
      },
      {
        text: 'A small duck also swims in the tab and in the row of the sidebar of each terminal that works, even if you do not look at it. With the group folded, it shows in its heading.',
      },
      {
        text: 'While something installs (winget install, npm install, pip install…), the duck works as an engineer: a hard hat and a spanner that throws sparks.',
      },
      {
        text: 'When an agent asks you something to go on (a permission, its plan or a question with options), the small duck looks at a yellow «?» until you answer.',
      },
      {
        text: 'When an agent finishes its work, the small duck jumps and quacks among sparkles, next to the «:D», until you see it.',
      },
      {
        text: 'When a command that took a while or the work of an agent ends in an error, the small duck stays under a storm cloud, wet and with its eye red, next to a red «:(», until you see it.',
      },
      {
        text: 'A terminal at its prompt, with no agent, that goes 10 seconds without keys or output gets bored: its duck half closes its eye, lets out a «...» and yawns. After 5 minutes it falls asleep: it closes its eye. An agent that waits for your message does not get bored: it falls asleep after a minute. What you type wakes it up, and an agent whose screen keeps changing does not fall asleep.',
      },
      {
        text: 'With no internet, the small duck looks for the connection: it looks around while the bars of the signal try to fill up and go out. It shows in the terminals with an agent and in those that do nothing; a command at work keeps its duck, as it may not need the network, and an agent that asks you something keeps waiting for your answer. Windows says it, by the check it already runs: the app sends nothing to find out.',
      },
      { text: 'To stop it: Ctrl+C. If there is selected text, Ctrl+C copies it.', keys: 'Ctrl+C' },
      {
        text: 'With programs that talk to you (editors, ssh) the duck does not show. With an AI agent, the small duck swims while it thinks or uses its tools.',
      },
      {
        text: 'If you type in the program (an answer, a password), the duck goes away until the next command: the program is talking to you.',
      },
      {
        text: 'With the group folded, its heading shows a single duck: the one that asks; if none, the one that swims; if none, the one that celebrates. It sleeps only when no terminal works, asks or has just finished.',
      },
    ],
  },
  {
    id: 'agents',
    title: 'AI agents',
    summary:
      'Claude Code, Codex, Gemini CLI, OpenCode and GitHub Copilot CLI open as one more tab.',
    items: [
      {
        text: 'The installed ones show in the new terminal menu. The missing ones install from there, in a tab where you see the command.',
      },
      {
        text: 'Claude Code opens its classic view: the conversation stays in the history of the terminal and the scrollbar goes through it. When its box gets shorter (the / menu closes), the terminal leaves no black gap below: it shows what came before above. classic_view = false, in [claude_code] of the settings file, lets Claude Code choose.',
      },
      {
        text: 'You can add any other agent or tool in the settings, in [[agents]], with its name and its command.',
      },
      {
        text: 'If you choose the view of Claude Code with CLAUDE_CODE_NO_FLICKER or CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN in your environment, yours wins.',
      },
      {
        text: 'Paste a picture or a screenshot and the agent gets it as a picture ([Image #1] in Claude Code).',
        shortcuts: ['paste'],
      },
      { text: 'Write several lines without sending the message.', shortcuts: ['newline'] },
      {
        text: 'In the message to Claude Code you select as in a chat: Shift and the arrows, or the mouse. Delete or Backspace delete the selection and typing over it replaces it.',
      },
      {
        text: 'What Claude Code folds opens with a click: «… +70 lines» shows everything it did (Ctrl+O), and «↑ 66 more lines» shows the rest of the change it asks for (Page Up; Ctrl+End goes back to the question).',
        shortcuts: ['show-folded'],
      },
      {
        text: 'When an agent waits for your answer (a permission, its plan or a question with options), a rubber duck squeaks and a yellow number appears on its tab, on its project and on the taskbar. The number goes away when you go into its tab. It does not squeak if you are looking at that terminal.',
      },
      {
        text: 'With the window covered or minimised it also tells you, always, and the system shows what the agent asks for. «system = false» in [notifications] takes it away.',
      },
      {
        text: 'When an agent finishes its work and waits for your next message, the same duck squeaks and «:D» appears instead of the number: it asks for nothing, it is done. «done = false» in [notifications] takes it away.',
      },
      {
        text: 'When a command that took more than a second ends with an error code, or the work of an agent ends in an error of the API, the same duck squeaks and «:(» appears instead of the number. A command you stop with Ctrl+C does not count, and cmd does not say how its commands end. «failed = false» in [notifications] takes it away.',
      },
      {
        text: 'In [notifications]: sound = false quiets the duck, volume (from 0 to 1) changes its volume and badge = false takes away the numbers, the «:D» and the «:(».',
      },
      {
        text: 'Claude Code is recognised in full: its permissions, its plan and its questions with options. Codex, Gemini CLI, OpenCode and GitHub Copilot CLI, by the words of their request for permission.',
      },
      {
        text: 'The terminal opens the agent and passes it what you paste, but it does not control it or read what it does: it is a separate program, with its own permissions.',
      },
    ],
  },
  {
    id: 'panel',
    title: 'Side panel and browser',
    summary:
      'To the right of the terminals: the code the agent writes and a browser the agents can use while you watch.',
    items: [
      {
        text: 'Open it with the button on the right of the tab bar. It has three tabs: «Code», «Browser» and «DuckBord». Its edge drags to give it more or less room.',
        shortcuts: ['toggle-side-panel'],
      },
      {
        text: '«Code» shows the files that change in the folder of the terminal in use, the last one on top. It reads as in a code editor: on dark grey, with the usual monospaced letter (Consolas on Windows), the colours of its language (TypeScript, JavaScript, Rust, Python, Go, Java, C, C#, PHP, CSS, JSON, TOML, YAML, SQL, shell, HTML and Markdown, among others) and the line numbers kept still while the code scrolls sideways. A bar by the numbers marks the lines that changed. At the top, «Go to change», «Wrap» long lines (remembered) and «Copy» the file. The colours come from the palette of the look. It follows the last change until you choose a file. It skips node_modules, target, .git and the build folders.',
      },
      {
        text: 'In «Browser», a row gathers «Background» and the tabs of the browser of the panel; its + opens a new one. Type an address or what you want to search (DuckDuckGo).',
      },
      {
        text: '«Agents» is in «For your agents», at the top of «Extensions» (in «Settings» of the sidebar), and comes on: the first time, the app turns it on if you never touched it, and if you turn it off it does not come back on. With it, Claude Code, Gemini CLI, OpenCode and GitHub Copilot CLI get the browser as a tool (MCP) from their next session, and all five agents, Codex included, the other terminals (see «Terminals that work together»). When an agent opens a page, the panel shows it and you see its pointer, with its colour and its name.',
      },
      {
        text: '«Stop» takes the tab away from the agent: whatever it tries in the browser afterwards is rejected. «Let it go on» gives it back.',
      },
      {
        text: 'The browser uses a separate profile, without your accounts, cookies or passwords, and it empties when the app closes. It only opens http and https pages and downloads no files.',
      },
      {
        text: 'The agents reach it through a Windows pipe only your user can open, and only from a terminal of this app: there is no network port. When «Agents» is turned off, it is taken out of their settings.',
      },
      {
        text: '«Browser» shows the page an agent browses in the background and, below it, the activity: what each agent does in the browser, the task it says it works on and the commands of every terminal, the last one on top. The commands an agent runs inside itself are not there: only the agent knows them, and you see them in its terminal.',
      },
      {
        text: 'With BrowserSkynnet installed (a separate program), «Agents» also gives all five agents a browser in the background. They work in it without opening windows or moving your mouse, and the panel does not open on its own: a dot in the colour of the agent on the button of the panel tells you. In the «Browser» tab you see the page and its pointer while it browses, and you can stop it.',
      },
      {
        text: 'The browser in the background remembers the sites you sign in to in it, with browser-skynnet login. Any agent that uses it can act with those accounts: sign in only to the ones you want to lend it.',
      },
      { text: 'The browser works only on Windows for now. On Linux the panel shows the code.' },
    ],
  },
  {
    id: 'duckbord',
    title: 'DuckBord boards',
    summary: 'Your boards in the side panel, for you and for the agents, without opening DuckBord.',
    items: [
      {
        text: 'In the «DuckBord» tab of the side panel, pick the board of the project. The whole of DuckBord shows, with the same boards as its window: move cards, open them and edit them there. What the agents change shows at once. DuckBord connects by itself, without a window: when the terminal opens, if you used it here before, and when its tab shows. The panel goes back to the tab and the board you left.',
      },
      {
        text: '«List» leaves only the cards, by columns. The boards of the web always look like that. To see more columns of the board, widen the panel from its edge.',
      },
      {
        text: '«Settings» keeps the switches and «Open DuckBord in». The accounts of GitHub, Slack and Google are connected in the window of DuckBord, not in the panel.',
      },
      {
        text: 'With «Agents and other terminals» on, Claude Code, Codex, Gemini CLI, OpenCode and GitHub Copilot CLI use your boards from their next session, also outside Terminal_Duck. It comes on: the first time, the app turns it on if you never touched it. The board linked to the project is the one they use if you name no other.',
      },
      {
        text: '«Work», on a card of the list, opens a terminal of the project with your agent and that card typed. It runs when you press Enter. On the board, open the card and press «Open in Terminal_Duck»: it does the same.',
      },
      {
        text: 'The agents know the commands of the board. Ask for them in your own words: «what is next?», «start card 12», «note the progress», «finish the card», «create a card for…», «turn this plan into cards», «find the TODOs without a card», «bring the board up to date» or «leave the card ready for another agent». In Claude Code they are also in its menu: type / and look for duckbord.',
      },
      {
        text: '«Keep the board up to date» belongs to each project and starts off. On, the agents put the card of their task in progress and, when they finish, tick its subtasks, leave a comment and move it to review, without you asking. They do not create cards without asking you.',
      },
      {
        text: '«Open DuckBord in» opens the app or its page in your browser, at the board of the project. If a board is linked to the GitHub repository of the folder, the project is linked to it. Without a board, the main screen opens.',
      },
      {
        text: 'The command «duckbord» works in any terminal, without AI: «duckbord board» shows the board of the project and «duckbord add . Backlog Check the login» creates a card. «duckbord help» lists them all. It speaks the language of the terminal.',
      },
      {
        text: 'An agent cannot delete or archive a board: only ask for it. First a full copy is kept in the .duckbord folder of the project and another in the data of DuckBord, and DuckBord asks you. What other people will see (GitHub, Slack, calendars) is asked too.',
      },
      {
        text: 'The changes of an agent are undone with «duckbord undo» and the name of the board, or by asking it.',
      },
    ],
  },
  {
    id: 'team',
    title: 'Terminals that work together',
    summary:
      'The AI agents of your terminals can see each other, read each other, talk and open another terminal to share the work, whatever their set or their agent.',
    items: [
      {
        text: 'With «Agents» on (in «Settings › Extensions», in «For your agents»; it comes on), Claude Code, Codex, Gemini CLI, OpenCode and GitHub Copilot CLI get the tools of Terminal_Duck (MCP) from their next session.',
      },
      {
        text: 'terminals_list shows every terminal: its name, project, set, folder, agent and whether it works, asks or is free.',
      },
      {
        text: 'terminal_send sends a message to the agent of another terminal. It is typed in its box when it is free: not while it works, nor while it asks you something, nor while you type in it. Until then it waits in its queue. Its answer comes back the same way.',
      },
      {
        text: 'terminal_read reads what another terminal shows, for example the log of a server or the result of its tests.',
      },
      {
        text: 'terminal_open opens a new terminal in the same set and folder, with an installed agent and a task, which it gets as soon as it is ready.',
      },
      {
        text: 'Each message comes with a duck carrying a letter, which flies from one tab to the other, or from one card of the sidebar to the other. While they work together, their tabs show two ducks in the colour of the partner and a line joins their cards.',
      },
      {
        text: 'Press the two ducks of a tab to stop the messages between those two terminals; another press lets them through. What was waiting between them is dropped.',
      },
      {
        text: 'Only an agent running in a terminal of this app can use them. Nothing is ever typed into a shell without an agent. The text goes without control characters, 4000 at most, and a terminal sends 20 messages a minute at most, to stop two agents that answer each other without end.',
      },
      {
        text: 'With less movement asked by the system, the duck does not fly: the marks stay. It works only on Windows for now, like the browser for agents.',
      },
    ],
  },
  {
    id: 'extensions',
    title: 'Third-party extensions',
    summary:
      '«Extensions», in «Settings» of the sidebar, gathers what you added from third parties to your agents and to the app, and the libraries of the project, with what deserves a look.',
    items: [
      {
        text: 'At the top, «For your agents» has the switch «Agents»: the browser of the panel, the background one (BrowserSkynnet) and the other terminals for Claude Code, Codex, Gemini CLI, OpenCode and GitHub Copilot CLI. When you change it, it says what each agent got and reads their MCP servers again. DuckBord has its switch in its tab of the side panel.',
      },
      {
        text: 'It lists the MCP servers, plugins, skills, commands, hooks and extensions of Claude Code, Codex, Gemini CLI, OpenCode and GitHub Copilot CLI; the agents you added to the menu and the programs the app found; and the libraries of the project of the terminal in use.',
      },
      {
        text: 'In red, the risks: a key written in a file, a command that downloads a script and runs it, a serious vulnerability. In yellow, what is worth checking: packages without a fixed version, missing programs, commands that run by themselves.',
      },
      {
        text: '«Try» starts an MCP server as its agent would, or connects to its address, asks it for its tools and stops it. Before, it tells you what it will run.',
      },
      {
        text: '«Search vulnerabilities» sends OSV.dev the name and the version of each package, nothing else, and only when you press it.',
      },
      {
        text: 'Each skill and each command you can call says how: «Used with /deploy». The topic «Skill and MCP commands» puts them together by agent.',
      },
      {
        text: '«Only what asks for attention» leaves in sight what has a risk or something to check.',
      },
      {
        text: '«Show file» opens the folder of the file that declares it. It only reads and warns: it never changes the settings of an agent, and the keys never reach the window.',
      },
    ],
  },
  {
    id: 'commands',
    title: 'Skill and MCP commands',
    summary:
      'What you type in each agent to use your skills, your commands and your MCP servers. Below, the commands of each agent and what is on this computer, read from its files.',
    items: [
      {
        text: 'In Claude Code, a skill or a command is called with / and its name. Those of a plugin carry the plugin in front, and those of a subfolder, the folder.',
        command: '/plugin:skill',
      },
      {
        text: 'In Codex, a skill is called with $ and its name, inside your message.',
        command: '$skill',
      },
      {
        text: 'Gemini CLI and OpenCode use their skills by themselves, when the task fits. Their commands are written with / and their name.',
      },
      {
        text: 'The tools of an MCP server are used by the agent by itself, when it needs them. They show here after trying the server in «Extensions».',
      },
      {
        text: '«Copy» leaves the command on the clipboard, ready to paste in the agent. The search box filters by command, name, description or plugin.',
      },
      {
        text: 'Those of all your projects and those of the project of the terminal in use are read. Only files are read: nothing runs or connects.',
      },
    ],
  },
  {
    id: 'autopilot',
    title: 'Autopilot',
    summary:
      'It answers the AI agents for you when they ask for permission, by your rules, written in a .md file.',
    items: [
      {
        text: 'Turn it on with the «Autopilot» button of the bottom bar of each terminal. The first time you choose your .md or create an example one. When it is on, its mark is a robot duck, also on the tab.',
        shortcuts: ['autopilot'],
      },
      {
        text: 'Rules in three sections: «Allow», «Deny» and «Ask», one per line, like «- edit: src/**/*.css» or «- command: git push*». A file in Spanish («Permitir», «- editar: …») works the same.',
      },
      {
        text: 'A «Deny» rule always wins; among the others, the most concrete one. When it rejects, the agent gets the reason.',
      },
      {
        text: 'What no rule covers is asked to you, and the terminal offers you the rule: it is only added to the .md if you tick it.',
      },
      {
        text: 'You are always asked about what is outside the folder of the project, credentials and destructive commands, whatever the rules say.',
      },
      { text: '«Log» shows each decision: what the agent asked for, which rule applied and when.' },
      {
        text: 'If you plan with Claude Code in a project without rules, the terminal offers to prepare them: it writes down the permissions you answer in its bar and, when the plan waits for your approval, adds the files and the build or test commands it names.',
      },
      {
        text: 'Then you choose: use those rules, use a .md of yours or go on without a pilot. You approve the plan in the agent. «Do not offer it again» turns it off (suggest_on_plan in [autopilot]).',
      },
    ],
  },
  {
    id: 'files',
    title: 'Files, pictures and links',
    summary: 'A terminal only gets text, so a file comes in as its path.',
    items: [
      {
        text: 'Paste files copied in the file explorer, or drop them on the window: they come in as paths, with the quotes of your shell.',
        shortcuts: ['paste'],
      },
      {
        text: 'A screenshot (Windows+Shift+S) is saved as «Screen Shot N.png»: an agent gets it as a picture and a shell, as a path.',
      },
      {
        text: 'When you paste a picture you see its real thumbnail over the terminal for 5 seconds; then it goes on its own, or sooner with its ×. If you paste several, they pile up like cards: under the pointer they open and stay while it is on them, and they close one by one or all with «Close all».',
      },
      {
        text: 'A click on a web address opens it in the browser; on a path, shows it in the file explorer. A file never runs.',
        keys: 'Clic',
      },
      {
        text: 'Full paths, paths from ~, paths relative to your folder (src/app.ts) and file:// are recognised. Only what exists on your computer is underlined. The links Claude Code marks open even if they take several rows.',
      },
      {
        text: 'When the mouse goes over the path of a picture (PNG, JPG, WebP or GIF), the picture appears next to the pointer.',
      },
      {
        text: 'Any file works except videos. Each path goes with the quotes of your shell; in WSL, C:\\folder is written /mnt/c/folder.',
      },
      {
        text: 'Pasted pictures are saved on your computer and deleted by themselves after 7 days.',
      },
      {
        text: 'What is pasted comes in without control characters: a text copied from a web page cannot run anything on its own.',
      },
    ],
  },
  {
    id: 'place',
    title: 'Where you are and Cinema Duck',
    summary: 'The bar under each terminal says where you are and what you can do from there.',
    items: [
      {
        text: 'It shows the folder the shell is in (your home folder is ~) and its Git branch. The branch is read from the files of the repository: Git is not needed and nothing runs.',
      },
      { text: '«File explorer» opens that folder.', shortcuts: ['open-folder'] },
      {
        text: 'With Claude Code, both follow the folder it works in now, also a subfolder. With other agents, the folder where they started. In a project, never your user folder.',
      },
      {
        text: '«Cinema Duck», with the screen of a cinema as its icon, is paused: it is to become an app of its own. Its button shows greyed and its shortcut does nothing. Meanwhile, ssh and the name of the computer, typed in the terminal, open a session on another computer.',
      },
      {
        text: '«Another computer…» asks for the computer by hand, as user@computer. For another port or other options, save it in ~/.ssh/config or write the ssh yourself.',
      },
      {
        text: 'In WSL, the bar shows the Linux folder, without a branch, and the explorer is turned off. The folders of another computer (\\\\server\\folder) are not shown.',
      },
      {
        text: 'The connection always goes out from your computer: the terminal opens no port and nobody can come in through it.',
      },
    ],
  },
  {
    id: 'tools',
    title: 'Tools of the computer',
    summary: 'What the terminal checks on your computer, and how to use Linux commands.',
    items: [
      {
        text: 'A bar recommends the missing tools: those the project of the terminal in use asks for (package.json asks for Node.js, Cargo.toml asks for Rust) and those the agents need. «See all» shows the 14 it knows, by groups. It installs them with a click, in a tab where you see the command.',
      },
      {
        text: 'When you type a command of a missing tool (cargo, python, rg), the help line offers to install it.',
        shortcuts: ['apply-fix'],
      },
      {
        text: '«Not now» stops offering the recommended ones until you close the terminal; «Do not show again» hides the full list. Nothing installs without a click.',
      },
      {
        text: 'On Windows, with Git for Windows, Linux commands like grep, ls or cat also work in PowerShell and cmd. Git Bash and WSL are the other two ways.',
      },
      {
        text: 'In PowerShell, ls, cat, rm, cp and mv are commands of its own and do not take the Linux options: the help line offers the PowerShell way.',
      },
      {
        text: 'On Linux, the terminal opens your login shell, and the help while typing works in bash, zsh and fish.',
      },
    ],
  },
  {
    id: 'look',
    title: 'Look',
    summary: 'Colours, letter, cursor and background, as you like.',
    items: [
      {
        text: '«Templates», in «Settings» of the sidebar, changes colours, letter and duck with a click, among nine. It only replaces [font], [cursor] and [theme], and before that it copies your file as config.backup.toml.',
        shortcuts: ['templates-menu'],
      },
      {
        text: 'Its shortcut opens the settings file. The changes apply when it is saved. If it has an error, the terminal shows it and keeps the previous settings.',
        shortcuts: ['open-config'],
      },
      {
        text: 'In the file: [theme] with preset, background and accent; [theme.ansi] with the 16 colours; [cursor] with style and blink; [font] with family and size; [background] with image and dim.',
      },
      {
        text: 'Text larger, smaller or normal.',
        shortcuts: ['zoom-in', 'zoom-out', 'zoom-reset'],
      },
      {
        text: 'The whole app writes with the same letter: bars, tabs, panels, menus, help, news and windows. It is the letter of the look, the one the terminal uses: out of the factory, the pixel Unifont. Changing the template changes it in the whole app. The sidebar writes a little smaller, so that more rows fit.',
      },
      {
        text: 'The icons are drawn dot by dot, like the duck, in the colour of the text around them and a little smaller than its letter. Each dot takes whole pixels of your screen, at any scale of Windows, so that they look sharp.',
      },
      { text: 'Full screen.', shortcuts: ['fullscreen'] },
      {
        text: 'Any shortcut can be changed: in the list of shortcuts, «Change» and press the new combination. It is saved in the [shortcuts] section of the settings file.',
        shortcuts: ['help'],
      },
    ],
  },
  {
    id: 'storage',
    title: 'Where it keeps its files',
    summary:
      'Three folders, each with its job. To open one, paste its path in the bar of the file explorer.',
    items: [
      {
        text: 'Settings: config.toml, its copy and your projects. On Windows, %APPDATA%\\terminal; on Linux, ~/.config/terminal.',
      },
      {
        text: 'Data: the remembered commands, the pasted pictures, the last session and the log of the app (logs). On Windows, %LOCALAPPDATA%\\terminal\\data; on Linux, ~/.local/share/terminal/data.',
      },
      {
        text: 'Program: the app, the uninstaller, and README.txt and LEEME.txt (the same in Spanish), which explain file by file what each thing is, how to check an installer and how to uninstall.',
      },
      {
        text: 'Deleting the data folder breaks nothing: only the remembered commands, the pasted pictures, the last session and the log are lost. Deleting the settings folder gives back the factory look.',
      },
      { text: 'Uninstalling touches neither the settings nor the data.' },
    ],
  },
  {
    id: 'updates',
    title: 'Updates',
    summary: 'The terminal updates itself from the GitHub releases.',
    items: [
      {
        text: 'It looks for new versions when it opens and every 6 hours, and only accepts the ones that carry the signature of Terminal_Duck.',
      },
      {
        text: 'As soon as there is one, an icon with a blue dot appears at the top right. The version downloads by itself, and the icon says how it goes.',
      },
      {
        text: '«Updates», in «Settings» of the sidebar, shows the installed version and whether there is a new one. «Check now» looks at once.',
      },
      {
        text: 'When it is ready, you can install it now: «Install now» closes the terminals and opens the app again with your projects. If not, it installs by itself when the terminal closes.',
      },
      {
        text: 'The same icon tells you about new versions of BrowserSkynnet, the browser your agents use in the background, if you have it installed. «Update BrowserSkynnet» changes it without closing terminals or stopping agents. It is never installed unless you press it.',
      },
      { text: 'Your settings, your projects and your history are not touched.' },
      {
        text: "The first time you open a new version, the «What's new» window explains each addition, change and fix, and what you should know if you come from the previous one. It comes inside the app: it needs no internet.",
      },
      { text: "«What's new», at the foot of this help, opens it again with every version." },
      { text: 'Only the release marked «Latest» counts: a draft or a pre-release reaches nobody.' },
      {
        text: 'Turn off «Look automatically», in «Updates», and the terminal only connects to GitHub when you press «Check now». It is check = false in [updates].',
      },
    ],
  },
  {
    id: 'log',
    title: 'Log and faults',
    summary:
      'The terminal writes down what happens to it to check that it works well, and keeps a history of its faults. Everything stays on your computer; if something fails, you can report it from here.',
    items: [
      {
        text: 'It writes down unexpected closes, errors of the window, shells that do not open or that close by themselves right after opening, and what is slow: the start, opening a shell and operations of more than a second.',
      },
      {
        text: 'Each fault shows once, with how many times it happened, since which version and when the last one was. A red dot on ? tells about new faults; warnings (something slow) do not light it.',
      },
      {
        text: 'It never writes down the commands you type, what the terminals show, the clipboard, your variables or the content of your files. Keys and your user name in paths are covered before writing.',
      },
      {
        text: '«Check now» checks the settings, the folders, the shells, the prompt marks, WebView2, the history, the last session and the updates.',
      },
      {
        text: '«See report» shows exactly what would be shared. «Report» or «Prepare issue on GitHub» copy it and open a new issue with a summary: you paste it, check it and send it yourself. The app sends nothing on its own.',
      },
      {
        text: 'The log is in the data folder, in logs: terminal-duck.log, which keeps about 4 MB at most, and faults.json, the history (200 faults or 90 days).',
      },
      {
        text: 'With level in [log] you choose the least that is written down: "info" (everything), "warn" or "error". The history of faults is always kept.',
      },
    ],
  },
  {
    id: 'scope',
    title: 'Reach and limits',
    summary: 'What the terminal does for you, and what it does not.',
    items: [
      {
        text: 'It runs what you type, nothing else. Pasting does not run, and each install shows in its tab.',
      },
      {
        text: 'The help comes from a list of commands it carries inside: it uses no internet or AI, and what you type does not leave your computer.',
      },
      {
        text: 'It only connects to the internet to look for updates, which can be turned off, to show the pages that open in the browser of the panel and, when you ask for it in «Extensions», to search vulnerabilities or try an MCP server that lives at an address.',
      },
      {
        text: 'The log of faults does not leave your computer unless you share it: reporting opens GitHub with the report on your clipboard, and you send it.',
      },
      {
        text: 'It is not an editor nor a development environment: it works with the shells and programs you already have.',
      },
      {
        text: 'What an AI agent does depends on it and on the permissions you give it, not on the terminal.',
      },
      { text: 'In WSL, the help does not know which programs are inside Linux.' },
      {
        text: 'For now the autopilot answers Claude Code. With other agents, the terminal tells you and you answer in the agent.',
      },
      {
        text: 'The Windows installer does not carry an Authenticode signature yet: Windows warns the first time you download it. The updates are signed.',
      },
      {
        text: 'The filter of the history lowers the risk, it does not remove it: a secret written in another way would be kept.',
      },
    ],
  },
];
