//! What needs the operating system: other programs, and this one's handles.

use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

/// The `duckbord` program. Terminal_Duck uses this library from its own
/// program, and keeps `duckbord` next to it.
pub fn own_program() -> io::Result<PathBuf> {
    Ok(std::env::current_exe()?.with_file_name(if cfg!(windows) {
        "duckbord.exe"
    } else {
        "duckbord"
    }))
}

/// Starts `program` on its own: it lives on when this one ends, with nothing
/// of it in its hands.
pub fn start(program: &Path, args: &[&str]) -> io::Result<()> {
    let command = || {
        let mut command = Command::new(program);
        command
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        // Editors built on Electron leave these to their terminals, and with
        // them DuckBord would start as a bare Node instead of as an app.
        for name in [
            "ELECTRON_RUN_AS_NODE",
            "ELECTRON_NO_ASAR",
            "ELECTRON_OVERRIDE_DIST_PATH",
            "NODE_OPTIONS",
        ] {
            command.env_remove(name);
        }
        if let Some(folder) = program.parent() {
            command.current_dir(folder);
        }
        command
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        use windows_sys::Win32::System::Threading::{
            CREATE_BREAKAWAY_FROM_JOB, CREATE_NEW_PROCESS_GROUP, DETACHED_PROCESS,
        };
        let alone = DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP;
        // Agents run their servers in a job that ends with them. Not every
        // job lets its programs leave: inside it is better than not at all.
        command()
            .creation_flags(alone | CREATE_BREAKAWAY_FROM_JOB)
            .spawn()
            .or_else(|_| command().creation_flags(alone).spawn())?;
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command().process_group(0).spawn()?;
    }
    Ok(())
}

/// Keeps this program's own input and output from passing to the ones it
/// starts: DuckBord would hold them open, and the agent would wait forever for
/// the end of a conversation that is over.
#[cfg(windows)]
pub fn keep_handles() {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Foundation::{SetHandleInformation, HANDLE_FLAG_INHERIT};
    for handle in [
        io::stdin().as_raw_handle(),
        io::stdout().as_raw_handle(),
        io::stderr().as_raw_handle(),
    ] {
        if !handle.is_null() {
            // SAFETY: the handles are this program's own and stay open while
            // it runs; the call only changes one flag of them.
            unsafe { SetHandleInformation(handle, HANDLE_FLAG_INHERIT, 0) };
        }
    }
}

#[cfg(not(windows))]
pub fn keep_handles() {}

/// Opens an address of DuckBord in the person's browser. Only ever called with
/// addresses written in this program (web.rs), never with an agent's words.
pub fn open_in_browser(url: &str) -> io::Result<()> {
    // In tests: the address goes to a file, and the test opens it.
    match crate::paths::for_tests("DUCKBORD_URL_FILE") {
        Some(file) => std::fs::write(file, url),
        None => open(url),
    }
}

#[cfg(windows)]
fn open(url: &str) -> io::Result<()> {
    use std::ptr::null;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let wide = |text: &str| -> Vec<u16> { text.encode_utf16().chain([0]).collect() };
    let (verb, url) = (wide("open"), wide(url));
    // SAFETY: both texts end in zero and outlive the call; every other
    // argument is allowed to be null.
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            url.as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        )
    };
    // Above 32 means that it worked.
    if result as usize > 32 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

#[cfg(not(windows))]
fn open(url: &str) -> io::Result<()> {
    let program = if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "/usr/bin/xdg-open"
    };
    start(Path::new(program), &[url])
}
