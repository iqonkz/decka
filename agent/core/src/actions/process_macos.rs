//! launch / open_url / system on macOS (DATA_MODEL.md 2.3, TASKS.md TM.2). Always `Command` without a shell; spawn and forget.

use std::path::Path;
use std::process::{Command, Stdio};

use crate::model::SystemOp;

/// `open` hands a URL to the default browser and a bundle id to Launch Services.
const OPEN: &str = "/usr/bin/open";
const PMSET: &str = "/usr/bin/pmset";
const OSASCRIPT: &str = "/usr/bin/osascript";

fn spawn(mut cmd: Command) -> Result<(), String> {
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    // The child is not awaited: success means the process was started.
    cmd.spawn().map(drop).map_err(|e| e.to_string())
}

/// The `CFBundleIdentifier` of an `.app` bundle (binary or XML `Info.plist`).
pub fn bundle_id(app: &Path) -> Option<String> {
    let info = plist::Value::from_file(app.join("Contents/Info.plist")).ok()?;
    info.as_dictionary()?.get("CFBundleIdentifier")?.as_string().map(str::to_string)
}

/// What `launch` runs: an `.app` through Launch Services (`open -b <bundle id>`, else `open -a <path>`), anything else as
/// a program. `hidden` has no meaning on a Mac: nothing started from here gets a console window.
pub fn launch_command(program: &str, args: &[String], cwd: Option<&str>) -> Command {
    let path = Path::new(program);
    let mut cmd;
    if program.ends_with(".app") && path.is_dir() {
        cmd = Command::new(OPEN);
        match bundle_id(path) {
            Some(id) => cmd.arg("-b").arg(id),
            None => cmd.arg("-a").arg(program),
        };
        if !args.is_empty() {
            cmd.arg("--args").args(args);
        }
    } else {
        cmd = Command::new(program);
        cmd.args(args);
        if let Some(dir) = cwd {
            cmd.current_dir(dir);
        }
    }
    cmd
}

pub fn launch(program: &str, args: &[String], cwd: Option<&str>, _hidden: bool) -> Result<(), String> {
    spawn(launch_command(program, args, cwd))
}

pub fn open_url(url: &str) -> Result<(), String> {
    let parsed = url::Url::parse(url).map_err(|e| format!("invalid URL: {e}"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("unsupported URL scheme".to_string());
    }
    let mut cmd = Command::new(OPEN);
    cmd.arg(parsed.as_str());
    spawn(cmd)
}

/// What a system operation does on a Mac (DATA_MODEL.md 10.8).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SystemPlan {
    Program { program: &'static str, args: &'static [&'static str] },
    /// Pressed as keys by the runner: Control+Command+Q locks the screen.
    LockKeys,
    /// Windows only (catalog `platforms: ["windows"]`): hibernation, Task Manager, Windows settings, the recycle bin.
    Unavailable,
}

/// Pure mapping from the operation to what is run; nothing is executed here. `loginwindow` takes the Apple events of the
/// Apple menu without asking for the Automation permission.
pub fn system_plan(op: SystemOp) -> SystemPlan {
    let program = |program, args| SystemPlan::Program { program, args };
    match op {
        SystemOp::Lock => SystemPlan::LockKeys,
        SystemOp::Sleep => program(PMSET, &["sleepnow"]),
        SystemOp::DisplayOff => program(PMSET, &["displaysleepnow"]),
        SystemOp::Shutdown => program(OSASCRIPT, &["-e", "tell application \"loginwindow\" to «event aevtrsdn»"]),
        SystemOp::Restart => program(OSASCRIPT, &["-e", "tell application \"loginwindow\" to «event aevtrrst»"]),
        SystemOp::Signout => program(OSASCRIPT, &["-e", "tell application \"loginwindow\" to «event aevtrlgo»"]),
        SystemOp::Explorer => program(OPEN, &["-b", "com.apple.finder"]),
        SystemOp::Hibernate | SystemOp::TaskManager | SystemOp::Settings | SystemOp::EmptyRecycleBin => SystemPlan::Unavailable,
    }
}

/// Runs the operations that are programs; `LockKeys` belongs to the runner (it has the keyboard).
pub fn system(op: SystemOp) -> Result<(), String> {
    match system_plan(op) {
        SystemPlan::Program { program, args } => {
            let mut cmd = Command::new(program);
            cmd.args(args);
            spawn(cmd)
        }
        SystemPlan::LockKeys | SystemPlan::Unavailable => Err(crate::platform::UNAVAILABLE.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launching_a_missing_program_fails() {
        assert!(launch("decka-no-such-program", &[], None, false).is_err());
    }

    #[test]
    fn open_url_rejects_non_http_schemes() {
        assert_eq!(open_url("file:///etc/hosts"), Err("unsupported URL scheme".to_string()));
        assert!(open_url("not a url").is_err());
    }

    #[test]
    fn system_ops_map_to_mac_programs_and_windows_ones_are_unavailable() {
        assert_eq!(system_plan(SystemOp::Sleep), SystemPlan::Program { program: PMSET, args: &["sleepnow"] });
        assert_eq!(system_plan(SystemOp::DisplayOff), SystemPlan::Program { program: PMSET, args: &["displaysleepnow"] });
        assert_eq!(system_plan(SystemOp::Explorer), SystemPlan::Program { program: OPEN, args: &["-b", "com.apple.finder"] });
        assert!(matches!(system_plan(SystemOp::Shutdown), SystemPlan::Program { program: OSASCRIPT, .. }));
        assert_eq!(system_plan(SystemOp::Lock), SystemPlan::LockKeys);
        for op in [SystemOp::Hibernate, SystemOp::TaskManager, SystemOp::Settings, SystemOp::EmptyRecycleBin] {
            assert_eq!(system_plan(op), SystemPlan::Unavailable, "{op:?}");
            assert_eq!(system(op), Err(crate::platform::UNAVAILABLE.to_string()));
        }
    }

    /// A bundle as on disk: `Contents/Info.plist` with the identifier.
    fn fake_app(dir: &Path, name: &str, id: Option<&str>) -> std::path::PathBuf {
        let app = dir.join(format!("{name}.app"));
        std::fs::create_dir_all(app.join("Contents")).unwrap();
        let mut info = plist::Dictionary::new();
        info.insert("CFBundleName".into(), name.into());
        if let Some(id) = id {
            info.insert("CFBundleIdentifier".into(), id.into());
        }
        plist::Value::Dictionary(info).to_file_xml(app.join("Contents/Info.plist")).unwrap();
        app
    }

    fn argv(cmd: &Command) -> (String, Vec<String>) {
        (cmd.get_program().to_string_lossy().into_owned(), cmd.get_args().map(|a| a.to_string_lossy().into_owned()).collect())
    }

    #[test]
    fn an_app_is_opened_by_its_bundle_id_with_its_arguments() {
        let dir = tempfile::tempdir().unwrap();
        let app = fake_app(dir.path(), "Notes", Some("com.example.notes"));
        let cmd = launch_command(app.to_str().unwrap(), &["--new".to_string()], None);
        assert_eq!(argv(&cmd), (OPEN.to_string(), vec!["-b".into(), "com.example.notes".into(), "--args".into(), "--new".into()]));
    }

    #[test]
    fn an_app_without_an_id_is_opened_by_path_and_a_program_runs_as_is() {
        let dir = tempfile::tempdir().unwrap();
        let app = fake_app(dir.path(), "Old", None);
        let path = app.to_str().unwrap().to_string();
        assert_eq!(argv(&launch_command(&path, &[], None)), (OPEN.to_string(), vec!["-a".into(), path]));
        assert_eq!(argv(&launch_command("/bin/echo", &["hi".to_string()], None)), ("/bin/echo".to_string(), vec!["hi".to_string()]));
    }
}
