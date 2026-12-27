TERMINAL_DUCK: WHAT IS ON YOUR COMPUTER AND WHERE
=================================================

Version 0.3A (installers and packages show it as 0.3.0: they only accept
numbers).

This file is installed next to the program. It explains which files the
terminal puts on your computer, what each one is for and how to check
them. LEEME.txt says the same in Spanish.


1. THREE FOLDERS, EACH WITH ONE JOB
-----------------------------------

  PROGRAM         what the installer put. Nobody else changes it.
  SETTINGS        what you write: look, shell, agents, language.
  DATA            what the terminal keeps while you use it.

Deleting DATA breaks nothing: only the remembered commands and the pasted
pictures are lost. Deleting SETTINGS brings the terminal back to its
factory look. PROGRAM is removed with the uninstaller.


2. WINDOWS
----------

  PROGRAM         C:\Program Files (x86)\Terminal_Duck\
                    terminal-duck.exe    the app
                    uninstall.exe        the uninstaller
                    README.txt           this file
                    LEEME.txt            this file, in Spanish

  SETTINGS        %APPDATA%\terminal\
                    config.toml          your settings (by hand; shortcuts, shell and language also from the app)
                    config.backup.toml   the previous one, after applying a template
                    workspace.json       your projects and their terminals
                    autopilot.json       which rules the autopilot uses
                    autopilot\           example rules of the autopilot

  DATA            %LOCALAPPDATA%\terminal\data\
                    history.txt          remembered commands, one per line
                    pasted\              pasted pictures (deleted after 7 days)
                    shell\               startup file for zsh
                    logs\                log of the app and its history of faults;
                                         the help (?) shows them in «Log and faults»

  Shortcut        Start menu > Terminal_Duck

Only an administrator can change the PROGRAM folder: neither another
program nor a slip can replace the app. The other two are yours.

To go to one of those paths, paste it in the bar of the File Explorer or
in the Run box (Windows + R).


3. LINUX
--------

With a .deb or .rpm package:

  PROGRAM         /usr/bin/terminal-duck                          the app
                  /usr/lib/Terminal_Duck/README.txt               this file
                  /usr/lib/Terminal_Duck/LEEME.txt                this file, in Spanish
                  /usr/share/applications/Terminal_Duck.desktop   menu entry
                  /usr/share/icons/hicolor/                       icons

With the AppImage (installed with install.sh):

  PROGRAM         ~/.local/bin/terminal-duck                      the whole app
                  ~/.local/share/applications/terminal-duck.desktop

In both cases:

  SETTINGS        ~/.config/terminal/
                    config.toml, config.backup.toml, workspace.json

  DATA            ~/.local/share/terminal/data/
                    history.txt, pasted/, shell/, logs/


4. OPENING IT FROM A TERMINAL
-----------------------------

  Windows   & "${env:ProgramFiles(x86)}\Terminal_Duck\terminal-duck.exe"
  Linux     terminal-duck


5. CHECKING THAT THE INSTALLER IS THE PUBLISHED ONE
---------------------------------------------------

Each version is published with a SHA256SUMS file: the sum of each
installer. Download both to the same folder and compare.

  Windows   Get-FileHash .\terminal-duck-setup-x64.exe -Algorithm SHA256
            (the result must be the sum SHA256SUMS has)

  Linux     sha256sum -c SHA256SUMS --ignore-missing

The install commands (install.ps1, install.sh) make this check by
themselves and install nothing if it does not match.

Versions:  https://github.com/DevKAlpha/Terminal_Duck/releases


6. UPDATES
----------

The terminal updates itself from the GitHub releases. When it opens, and
every 6 hours, it looks for a new version; if there is one, it downloads
it and checks its signature. When it is ready, an icon with a blue dot
shows at the top right: from there you can install it now. If not, it
installs by itself when the terminal closes. Settings, projects and
history are not touched.

So that it never connects to GitHub by itself, write in config.toml:

  [updates]
  check = false


7. LANGUAGE
-----------

The terminal speaks Spanish and English. The first time it opens it asks
which; «Language», in the sidebar, changes it any time. It is the line
language = "en" (or "es") at the top of config.toml.


8. UNINSTALLING
---------------

  Windows   Settings > Apps > Installed apps > Terminal_Duck
            or run uninstall.exe in the folder of the program.
  Debian    sudo apt remove terminal-duck
  Fedora    sudo dnf remove terminal-duck
  AppImage  delete ~/.local/bin/terminal-duck and
            ~/.local/share/applications/terminal-duck.desktop

Uninstalling does not delete SETTINGS or DATA. If you are not going to use
the terminal again, delete those two folders by hand.
