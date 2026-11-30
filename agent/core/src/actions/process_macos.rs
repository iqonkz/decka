//! launch / open_url / system on macOS (DATA_MODEL.md 2.3). Always `Command` without a shell; spawn and forget.

use std::process::{Command, Stdio};

use crate::model::SystemOp;

/// `open` hands a URL to the default browser and a bundle id to Launch Services.
const OPEN: &str = "/usr/bin/open";

fn spawn(mut cmd: Command) -> Result<(), String> {
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    // The child is not awaited: success means the process was started.
    cmd.spawn().map(drop).map_err(|e| e.to_string())
}

/// `hidden` has no meaning on macOS: programs started from here never get a console window.
pub fn launch(program: &str, args: &[String], cwd: Option<&str>, _hidden: bool) -> Result<(), String> {
    let mut cmd = Command::new(program);
    cmd.args(args);
    if let Some(dir) = cwd {
        cmd.current_dir(dir);
    }
    spawn(cmd)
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

pub fn system(_op: SystemOp) -> Result<(), String> {
    Err(crate::platform::UNAVAILABLE.to_string())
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
}
