//! The real executor on a Mac (TASKS.md TM.2): keys and media keys through CGEvent (enigo), programs and sites through
//! `open`, system operations through `pmset` and `loginwindow`. Pressing keys needs the Accessibility permission; without
//! it a key action answers [`crate::platform::NEED_ACCESS`] instead of doing nothing.

use std::sync::mpsc::{self, Receiver, Sender};
use std::time::Duration;

use enigo::{Direction, Enigo, Key, Keyboard, Settings};

use super::keys_macos::{self as keys, Plan};
use super::process::{self, SystemPlan};
use super::ActionRunner;
use crate::model::{Action, ShotArea};
use crate::platform::{NEED_ACCESS, UNAVAILABLE};
use crate::voice::winops::WindowOp;

/// Pause between the presses of a combination and before the release, as on Windows.
const BETWEEN_KEYS: Duration = Duration::from_millis(10);
const HOLD: Duration = Duration::from_millis(30);

#[link(name = "ApplicationServices", kind = "framework")]
unsafe extern "C" {
    fn AXIsProcessTrusted() -> bool;
}

/// Whether macOS lets this process send keys (System Settings → Privacy & Security → Accessibility).
pub fn may_control() -> bool {
    // SAFETY: a plain query without arguments.
    unsafe { AXIsProcessTrusted() }
}

/// The page of System Settings where Decka gets the permission.
pub const ACCESS_SETTINGS_URL: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility";

/// Opens that page; the address is a constant of the agent, nothing from outside.
pub fn open_access_settings() -> Result<(), String> {
    std::process::Command::new("/usr/bin/open").arg(ACCESS_SETTINGS_URL).spawn().map(drop).map_err(|e| e.to_string())
}

enum Keys {
    /// Press in order, pause, release in reverse order.
    Combo(Vec<Key>),
    Click(Key),
}

struct Job {
    keys: Keys,
    reply: Sender<Result<(), String>>,
}

fn combo(enigo: &mut Enigo, keys: Vec<Key>) -> Result<(), String> {
    let mut pressed: Vec<Key> = Vec::new();
    for key in keys {
        if let Err(e) = enigo.key(key, Direction::Press) {
            for p in pressed.iter().rev() {
                let _ = enigo.key(*p, Direction::Release);
            }
            return Err(e.to_string());
        }
        pressed.push(key);
        std::thread::sleep(BETWEEN_KEYS);
    }
    std::thread::sleep(HOLD);
    let mut first_error = None;
    for p in pressed.iter().rev() {
        if let Err(e) = enigo.key(*p, Direction::Release) {
            first_error.get_or_insert(e.to_string());
        }
    }
    first_error.map_or(Ok(()), Err)
}

/// One thread owns the `Enigo`; it is made at the first job after the permission is there (it may come later).
fn serve(rx: Receiver<Job>) {
    let mut enigo: Option<Enigo> = None;
    for job in rx {
        if enigo.is_none() && may_control() {
            let settings = Settings { open_prompt_to_get_permissions: false, ..Settings::default() };
            enigo = Enigo::new(&settings).map_err(|e| tracing::warn!("keyboard unavailable: {e}")).ok();
        }
        let result = match (&mut enigo, may_control()) {
            (Some(enigo), true) => match job.keys {
                Keys::Combo(keys) => combo(enigo, keys),
                Keys::Click(key) => enigo.key(key, Direction::Click).map_err(|e| e.to_string()),
            },
            _ => Err(NEED_ACCESS.to_string()),
        };
        let _ = job.reply.send(result);
    }
}

pub struct MacRunner {
    keyboard: Sender<Job>,
}

impl MacRunner {
    pub fn new() -> MacRunner {
        let (tx, rx) = mpsc::channel();
        std::thread::Builder::new().name("decka-keys".into()).spawn(move || serve(rx)).expect("the keyboard thread");
        MacRunner { keyboard: tx }
    }

    fn send(&self, keys: Keys) -> Result<(), String> {
        let (reply, answer) = mpsc::channel();
        self.keyboard.send(Job { keys, reply }).map_err(|_| "keyboard thread stopped".to_string())?;
        answer.recv().map_err(|_| "keyboard thread stopped".to_string())?
    }

    fn names(&self, names: &[&str]) -> Result<(), String> {
        let owned: Vec<String> = names.iter().map(|n| n.to_string()).collect();
        self.hotkey(&owned)
    }

    fn hotkey(&self, names: &[String]) -> Result<(), String> {
        match keys::plan(names) {
            Plan::Keys(k) => self.send(Keys::Combo(k)),
            Plan::Unavailable => Err(UNAVAILABLE.to_string()),
            Plan::Unknown => Err("unknown key name".to_string()),
        }
    }
}

impl Default for MacRunner {
    fn default() -> Self {
        Self::new()
    }
}

impl ActionRunner for MacRunner {
    fn run(&self, _id: &str, action: &Action) -> Result<(), String> {
        match action {
            Action::Launch { program, args, cwd, hidden, .. } => {
                process::launch(program, args.as_deref().unwrap_or(&[]), cwd.as_deref(), hidden.unwrap_or(false))
            }
            Action::OpenUrl { url, .. } => process::open_url(url),
            Action::System { op, .. } => match process::system_plan(*op) {
                SystemPlan::LockKeys => self.names(&["ctrl", "cmd", "q"]),
                _ => process::system(*op),
            },
            Action::Hotkey { keys: names, .. } => self.hotkey(names),
            // The macOS shortcuts: the whole screen and a chosen area go to the desktop; a window has no single shortcut.
            Action::Screenshot { area, .. } => match area {
                ShotArea::Screen => self.names(&["cmd", "shift", "3"]),
                ShotArea::Region => self.names(&["cmd", "shift", "4"]),
                _ => Err(UNAVAILABLE.to_string()),
            },
            Action::Http { method, url, body, headers, .. } => {
                let code = crate::webhook::send(*method, url, body.as_deref(), headers.as_ref())?;
                tracing::info!("webhook answered {code}");
                crate::webhook::outcome(code)
            }
            Action::Media { op, .. } => self.send(Keys::Click(keys::map_media(*op).ok_or(UNAVAILABLE)?)),
            Action::Audio { op, .. } => crate::audio::toggle(*op),
            Action::Obs { .. } | Action::Twitch { .. } | Action::Youtube { .. } | Action::Sequence { .. } | Action::NotesRecord { .. } | Action::Ha { .. } => Err("not implemented yet".to_string()),
        }
    }

    fn window(&self, _op: WindowOp) -> Result<(), String> {
        Err(UNAVAILABLE.to_string())
    }

    fn seek(&self, _seconds: i32) -> Result<(), String> {
        Err(UNAVAILABLE.to_string())
    }
}
