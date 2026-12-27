//! The tools the terminal knows how to recommend, and how to install each one.

use serde::Serialize;

/// The kind of tool, so the user sees them in groups.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Group {
    /// What most work in a terminal ends up needing.
    Basic,
    /// The compiler or runtime of a programming language.
    Language,
    /// Shells and small programs that make a terminal nicer to use.
    Utility,
}

/// Whether the AI agents the terminal opens need a tool.
#[derive(Debug, Clone, Copy)]
pub enum AgentNeed {
    No,
    /// On every system, for this reason (in Spanish and in English).
    Everywhere([&'static str; 2]),
    /// On Windows only, for this reason (in Spanish and in English).
    OnWindows([&'static str; 2]),
}

/// Stands for "WSL has a Linux distribution" in [`Tool::programs`]: on
/// Windows `wsl.exe` is there even when nothing was ever installed.
pub const WSL_DISTRO: &str = "<a WSL distribution>";

pub struct Tool {
    pub id: &'static str,
    pub name: &'static str,
    /// The commands the user gains, shown next to the name.
    pub provides: &'static str,
    /// What it is for, in a few words, in Spanish and in English.
    pub about: [&'static str; 2],
    pub group: Group,
    /// Executables whose presence on PATH means the tool is installed: any one.
    pub programs: &'static [&'static str],
    /// What the user types to use it. Typing one while it is missing gets an
    /// offer to install it.
    pub commands: &'static [&'static str],
    pub website: &'static str,
    /// `(package manager executable, install command)`.
    pub installers: &'static [(&'static str, &'static str)],
    /// Files in a project folder that call for the tool: a name, or `*.ext`
    /// for any file with that extension.
    pub markers: &'static [&'static str],
    pub agents: AgentNeed,
    /// Only offered on Windows.
    pub windows_only: bool,
}

/// Package managers in the order they are tried. System managers come before
/// Homebrew, which can also be present on Linux as an extra.
pub const PACKAGE_MANAGERS: &[&str] = &["winget", "apt-get", "dnf", "pacman", "brew"];

pub const TOOLS: &[Tool] = &[
    Tool {
        id: "git",
        name: "Git",
        provides: "git",
        about: [
            "guarda la historia de tus proyectos",
            "keeps the history of your projects",
        ],
        group: Group::Basic,
        programs: &["git"],
        commands: &["git"],
        website: "https://git-scm.com/downloads",
        installers: &[
            ("winget", "winget install --exact --id Git.Git"),
            ("apt-get", "sudo apt-get install -y git"),
            ("dnf", "sudo dnf install -y git"),
            ("pacman", "sudo pacman -S --needed git"),
            ("brew", "brew install git"),
        ],
        markers: &[".git"],
        agents: AgentNeed::OnWindows([
            "Claude Code lo necesita en Windows",
            "Claude Code needs it on Windows",
        ]),
        windows_only: false,
    },
    Tool {
        id: "node",
        name: "Node.js",
        provides: "node, npm, npx",
        about: [
            "ejecuta JavaScript y trae npm",
            "runs JavaScript and brings npm",
        ],
        group: Group::Basic,
        programs: &["node"],
        commands: &["node", "npm", "npx"],
        website: "https://nodejs.org/en/download",
        installers: &[
            ("winget", "winget install --exact --id OpenJS.NodeJS.LTS"),
            ("apt-get", "sudo apt-get install -y nodejs npm"),
            ("dnf", "sudo dnf install -y nodejs npm"),
            ("pacman", "sudo pacman -S --needed nodejs npm"),
            ("brew", "brew install node"),
        ],
        markers: &["package.json"],
        agents: AgentNeed::Everywhere([
            "los agentes de IA se instalan con npm",
            "the AI agents install with npm",
        ]),
        windows_only: false,
    },
    Tool {
        id: "python",
        name: "Python",
        provides: "python, pip",
        about: ["ejecuta Python y trae pip", "runs Python and brings pip"],
        group: Group::Basic,
        programs: &["python", "python3", "py"],
        commands: &["python", "python3", "pip", "pip3", "py"],
        website: "https://www.python.org/downloads/",
        installers: &[
            ("winget", "winget install --exact --id Python.Python.3.15"),
            (
                "apt-get",
                "sudo apt-get install -y python3 python3-pip python3-venv",
            ),
            ("dnf", "sudo dnf install -y python3 python3-pip"),
            ("pacman", "sudo pacman -S --needed python python-pip"),
            ("brew", "brew install python"),
        ],
        markers: &["requirements.txt", "pyproject.toml", "setup.py", "Pipfile"],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "docker",
        name: "Docker",
        provides: "docker, docker compose",
        about: [
            "ejecuta programas en contenedores",
            "runs programs in containers",
        ],
        group: Group::Basic,
        programs: &["docker"],
        commands: &["docker"],
        website: "https://docs.docker.com/get-started/get-docker/",
        // No dnf entry: the package name differs between Fedora and RHEL.
        installers: &[
            ("winget", "winget install --exact --id Docker.DockerDesktop"),
            (
                "apt-get",
                "sudo apt-get install -y docker.io docker-compose-v2",
            ),
            ("pacman", "sudo pacman -S --needed docker docker-compose"),
            ("brew", "brew install --cask docker"),
        ],
        markers: &[
            "Dockerfile",
            "compose.yaml",
            "compose.yml",
            "docker-compose.yaml",
            "docker-compose.yml",
        ],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "gh",
        name: "GitHub CLI",
        provides: "gh",
        about: [
            "pull requests, issues y releases de GitHub desde la terminal",
            "GitHub pull requests, issues and releases from the terminal",
        ],
        group: Group::Basic,
        programs: &["gh"],
        commands: &["gh"],
        website: "https://cli.github.com/",
        installers: &[
            ("winget", "winget install --exact --id GitHub.cli"),
            ("apt-get", "sudo apt-get install -y gh"),
            ("dnf", "sudo dnf install -y gh"),
            ("pacman", "sudo pacman -S --needed github-cli"),
            ("brew", "brew install gh"),
        ],
        markers: &[],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "rust",
        name: "Rust",
        provides: "cargo, rustc",
        about: [
            "compila y gestiona proyectos de Rust",
            "builds and manages Rust projects",
        ],
        group: Group::Language,
        programs: &["cargo"],
        commands: &["cargo", "rustc", "rustup"],
        website: "https://www.rust-lang.org/tools/install",
        installers: &[
            ("winget", "winget install --exact --id Rustlang.Rustup"),
            ("apt-get", "sudo apt-get install -y cargo"),
            ("dnf", "sudo dnf install -y cargo"),
            ("pacman", "sudo pacman -S --needed rust"),
            ("brew", "brew install rust"),
        ],
        markers: &["Cargo.toml"],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "go",
        name: "Go",
        provides: "go",
        about: [
            "compila y gestiona proyectos de Go",
            "builds and manages Go projects",
        ],
        group: Group::Language,
        programs: &["go"],
        commands: &["go"],
        website: "https://go.dev/dl/",
        installers: &[
            ("winget", "winget install --exact --id GoLang.Go"),
            ("apt-get", "sudo apt-get install -y golang-go"),
            ("dnf", "sudo dnf install -y golang"),
            ("pacman", "sudo pacman -S --needed go"),
            ("brew", "brew install go"),
        ],
        markers: &["go.mod"],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "java",
        name: "Java (JDK)",
        provides: "java, javac",
        about: ["compila y ejecuta Java", "builds and runs Java"],
        group: Group::Language,
        programs: &["javac"],
        commands: &["java", "javac"],
        website: "https://adoptium.net/",
        installers: &[
            (
                "winget",
                "winget install --exact --id EclipseAdoptium.Temurin.25.JDK",
            ),
            ("apt-get", "sudo apt-get install -y default-jdk"),
            ("dnf", "sudo dnf install -y java-latest-openjdk-devel"),
            ("pacman", "sudo pacman -S --needed jdk-openjdk"),
            ("brew", "brew install openjdk"),
        ],
        markers: &["pom.xml", "build.gradle", "build.gradle.kts"],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "dotnet",
        name: ".NET SDK",
        provides: "dotnet",
        about: [
            "compila y ejecuta C#, F# y Visual Basic",
            "builds and runs C#, F# and Visual Basic",
        ],
        group: Group::Language,
        programs: &["dotnet"],
        commands: &["dotnet"],
        website: "https://dotnet.microsoft.com/download",
        // Debian and Fedora name the package after each version.
        installers: &[
            (
                "winget",
                "winget install --exact --id Microsoft.DotNet.SDK.10",
            ),
            ("pacman", "sudo pacman -S --needed dotnet-sdk"),
            ("brew", "brew install --cask dotnet-sdk"),
        ],
        markers: &[
            "global.json",
            "*.csproj",
            "*.fsproj",
            "*.vbproj",
            "*.sln",
            "*.slnx",
        ],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "pwsh",
        name: "PowerShell 7",
        provides: "pwsh",
        about: [
            "la PowerShell actual, más rápida que la de Windows",
            "the current PowerShell, faster than the one in Windows",
        ],
        group: Group::Utility,
        programs: &["pwsh"],
        commands: &["pwsh"],
        website: "https://learn.microsoft.com/powershell/scripting/install/installing-powershell",
        installers: &[("winget", "winget install --exact --id Microsoft.PowerShell")],
        markers: &[],
        agents: AgentNeed::No,
        windows_only: true,
    },
    Tool {
        id: "wsl",
        name: "WSL",
        provides: "wsl",
        about: [
            "un Linux dentro de Windows, como una terminal más",
            "a Linux inside Windows, as one more terminal",
        ],
        group: Group::Utility,
        programs: &[WSL_DISTRO],
        commands: &[],
        website: "https://learn.microsoft.com/windows/wsl/install",
        installers: &[("winget", "wsl --install")],
        markers: &[],
        agents: AgentNeed::No,
        windows_only: true,
    },
    Tool {
        id: "ripgrep",
        name: "ripgrep",
        provides: "rg",
        about: [
            "busca texto en los archivos de una carpeta, muy rápido",
            "searches text in the files of a folder, very fast",
        ],
        group: Group::Utility,
        programs: &["rg"],
        commands: &["rg"],
        website: "https://github.com/BurntSushi/ripgrep#installation",
        installers: &[
            (
                "winget",
                "winget install --exact --id BurntSushi.ripgrep.MSVC",
            ),
            ("apt-get", "sudo apt-get install -y ripgrep"),
            ("dnf", "sudo dnf install -y ripgrep"),
            ("pacman", "sudo pacman -S --needed ripgrep"),
            ("brew", "brew install ripgrep"),
        ],
        markers: &[],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "fzf",
        name: "fzf",
        provides: "fzf",
        about: [
            "elige archivos o comandos anteriores escribiendo parte del nombre",
            "picks files or earlier commands by typing part of the name",
        ],
        group: Group::Utility,
        programs: &["fzf"],
        commands: &["fzf"],
        website: "https://github.com/junegunn/fzf#installation",
        installers: &[
            ("winget", "winget install --exact --id junegunn.fzf"),
            ("apt-get", "sudo apt-get install -y fzf"),
            ("dnf", "sudo dnf install -y fzf"),
            ("pacman", "sudo pacman -S --needed fzf"),
            ("brew", "brew install fzf"),
        ],
        markers: &[],
        agents: AgentNeed::No,
        windows_only: false,
    },
    Tool {
        id: "jq",
        name: "jq",
        provides: "jq",
        about: ["lee y transforma JSON", "reads and transforms JSON"],
        group: Group::Utility,
        programs: &["jq"],
        commands: &["jq"],
        website: "https://jqlang.org/download/",
        installers: &[
            ("winget", "winget install --exact --id jqlang.jq"),
            ("apt-get", "sudo apt-get install -y jq"),
            ("dnf", "sudo dnf install -y jq"),
            ("pacman", "sudo pacman -S --needed jq"),
            ("brew", "brew install jq"),
        ],
        markers: &[],
        agents: AgentNeed::No,
        windows_only: false,
    },
];
