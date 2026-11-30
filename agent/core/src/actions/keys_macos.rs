//! Key names of `hotkey` and `media` actions on a Mac (DATA_MODEL.md 2.2, 2.3; TASKS.md TM.2).
//!
//! The names are those of Windows (`actions.json` is the same on both systems). `ctrl` stays Control; `win` becomes Command,
//! except in the combinations of [`WIN_COMBOS`], which have their own counterpart on a Mac. Letters, digits and punctuation
//! are sent by the virtual key code of the ANSI keyboard (`kVK_ANSI_*`), never as characters, so modifiers work on any layout.

use enigo::Key;

use crate::model::MediaOp;

/// A Windows combination (names in any order) and what is pressed on a Mac instead. `cmd` is a name of this table only.
const WIN_COMBOS: &[(&[&str], &[&str])] = &[
    (&["win", "d"], &["f11"]),                       // show the desktop
    (&["win", "l"], &["ctrl", "cmd", "q"]),          // lock the screen
    (&["win", "tab"], &["ctrl", "up"]),              // task view -> Mission Control
    (&["win", "period"], &["ctrl", "cmd", "space"]), // emoji
    (&["win"], &["cmd", "space"]),                   // Start -> Spotlight
    (&["printscreen"], &["cmd", "shift", "3"]),      // a picture of the screen to the desktop
];

/// Windows combinations with nothing like them on a Mac: the button answers "Not available on Mac".
const WIN_ONLY: &[&[&str]] = &[
    &["win", "v"], // clipboard history
];

/// What a `hotkey` action presses on a Mac.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Plan {
    Keys(Vec<Key>),
    /// A Windows combination without a counterpart.
    Unavailable,
    /// A name outside the allowed set (or a key a Mac keyboard does not have: F21–F24).
    Unknown,
}

fn same_set(names: &[String], combo: &[&str]) -> bool {
    names.len() == combo.len() && combo.iter().all(|c| names.iter().any(|n| n == c))
}

/// The keys of a combination of `actions.json`, Windows names translated.
pub fn plan(names: &[String]) -> Plan {
    if WIN_ONLY.iter().any(|combo| same_set(names, combo)) {
        return Plan::Unavailable;
    }
    let replaced: Vec<&str> = match WIN_COMBOS.iter().find(|(from, _)| same_set(names, from)) {
        Some((_, to)) => to.to_vec(),
        None => names.iter().map(String::as_str).collect(),
    };
    let keys: Option<Vec<Key>> = replaced.iter().map(|n| map_key(n)).collect();
    keys.map_or(Plan::Unknown, Plan::Keys)
}

/// One key name -> an enigo key; `None` outside the set. `win` and `cmd` are Command, `alt` is Option.
pub fn map_key(name: &str) -> Option<Key> {
    let code: u32 = match name {
        "ctrl" => return Some(Key::Control),
        "alt" => return Some(Key::Alt),
        "shift" => return Some(Key::Shift),
        "win" | "cmd" => return Some(Key::Meta),
        "enter" => 0x24,
        "esc" => 0x35,
        "space" => 0x31,
        "tab" => 0x30,
        "backspace" => 0x33,
        "delete" => 0x75, // forward delete
        "home" => 0x73,
        "end" => 0x77,
        "pageup" => 0x74,
        "pagedown" => 0x79,
        "up" => 0x7E,
        "down" => 0x7D,
        "left" => 0x7B,
        "right" => 0x7C,
        "insert" => 0x72, // the Help key sits where Insert is on a PC keyboard
        "period" => 0x2F,
        "comma" => 0x2B,
        "minus" => 0x1B,
        "equal" => 0x18,
        "slash" => 0x2C,
        "semicolon" => 0x29,
        _ => return char_or_f(name).map(Key::Other),
    };
    Some(Key::Other(code))
}

/// `kVK_ANSI_A` .. `kVK_ANSI_Z` in alphabetical order.
const LETTERS: [u32; 26] = [
    0x00, 0x0B, 0x08, 0x02, 0x0E, 0x03, 0x05, 0x04, 0x22, 0x26, 0x28, 0x25, 0x2E, 0x2D, 0x1F, 0x23, 0x0C, 0x0F, 0x01, 0x11, 0x20, 0x09,
    0x0D, 0x07, 0x10, 0x06,
];
/// `kVK_ANSI_0` .. `kVK_ANSI_9`.
const DIGITS: [u32; 10] = [0x1D, 0x12, 0x13, 0x14, 0x15, 0x17, 0x16, 0x1A, 0x1C, 0x19];
/// `kVK_F1` .. `kVK_F20`; a Mac has no F21–F24.
const F_KEYS: [u32; 20] = [
    0x7A, 0x78, 0x63, 0x76, 0x60, 0x61, 0x62, 0x64, 0x65, 0x6D, 0x67, 0x6F, 0x69, 0x6B, 0x71, 0x6A, 0x40, 0x4F, 0x50, 0x5A,
];

fn char_or_f(name: &str) -> Option<u32> {
    let mut chars = name.chars();
    let first = chars.next()?;
    if chars.next().is_none() {
        return match first {
            'a'..='z' => Some(LETTERS[(first as u8 - b'a') as usize]),
            '0'..='9' => Some(DIGITS[(first as u8 - b'0') as usize]),
            _ => None,
        };
    }
    let digits = name.strip_prefix('f')?;
    if digits.starts_with('0') || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let n: usize = digits.parse().ok()?;
    (1..=F_KEYS.len()).contains(&n).then(|| F_KEYS[n - 1])
}

/// The media key of an op; `None` for `shuffle` / `repeat`, which have no key.
pub fn map_media(op: MediaOp) -> Option<Key> {
    Some(match op {
        MediaOp::PlayPause => Key::MediaPlayPause,
        MediaOp::Next => Key::MediaNextTrack,
        MediaOp::Prev => Key::MediaPrevTrack,
        MediaOp::VolUp => Key::VolumeUp,
        MediaOp::VolDown => Key::VolumeDown,
        MediaOp::Mute => Key::VolumeMute,
        MediaOp::Shuffle | MediaOp::Repeat => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    /// The same 86 names as the Windows table (`keys.rs`).
    fn all_names() -> Vec<String> {
        let mut all = names(&["ctrl", "alt", "shift", "win"]);
        all.extend(('a'..='z').map(|c| c.to_string()));
        all.extend(('0'..='9').map(|c| c.to_string()));
        all.extend((1..=24).map(|n| format!("f{n}")));
        all.extend(names(&["enter", "esc", "space", "tab", "backspace", "delete", "home", "end", "pageup", "pagedown", "up", "down", "left", "right"]));
        all.extend(names(&["printscreen", "insert", "period", "comma", "minus", "equal", "slash", "semicolon"]));
        all
    }

    #[test]
    fn every_name_but_f21_to_f24_and_printscreen_maps_to_one_key() {
        let all = all_names();
        assert_eq!(all.len(), 86);
        let missing: Vec<&String> = all.iter().filter(|n| map_key(n).is_none()).collect();
        assert_eq!(missing, ["f21", "f22", "f23", "f24", "printscreen"]);
    }

    #[test]
    fn letters_digits_and_punctuation_are_ansi_key_codes() {
        for (name, code) in [("a", 0x00), ("s", 0x01), ("q", 0x0C), ("z", 0x06), ("1", 0x12), ("0", 0x1D), ("period", 0x2F), ("f11", 0x67)] {
            assert_eq!(map_key(name), Some(Key::Other(code)), "{name}");
        }
        for n in all_names() {
            assert!(!matches!(map_key(&n), Some(Key::Unicode(_))), "{n} must not be a character");
        }
    }

    #[test]
    fn ctrl_stays_control_and_win_is_command() {
        assert_eq!(plan(&names(&["ctrl", "c"])), Plan::Keys(vec![Key::Control, Key::Other(0x08)]));
        assert_eq!(plan(&names(&["win", "shift", "s"])), Plan::Keys(vec![Key::Meta, Key::Shift, Key::Other(0x01)]));
        assert_eq!(plan(&names(&["alt", "f4"])), Plan::Keys(vec![Key::Alt, Key::Other(0x76)]));
    }

    #[test]
    fn windows_combinations_get_their_mac_counterparts_in_any_order() {
        assert_eq!(plan(&names(&["win", "d"])), Plan::Keys(vec![Key::Other(0x67)]));
        assert_eq!(plan(&names(&["l", "win"])), Plan::Keys(vec![Key::Control, Key::Meta, Key::Other(0x0C)]));
        assert_eq!(plan(&names(&["win", "tab"])), Plan::Keys(vec![Key::Control, Key::Other(0x7E)]));
        assert_eq!(plan(&names(&["win"])), Plan::Keys(vec![Key::Meta, Key::Other(0x31)]));
        assert_eq!(plan(&names(&["printscreen"])), Plan::Keys(vec![Key::Meta, Key::Shift, Key::Other(0x14)]));
    }

    #[test]
    fn a_combination_without_a_counterpart_is_unavailable_and_an_unknown_name_is_unknown() {
        assert_eq!(plan(&names(&["win", "v"])), Plan::Unavailable);
        assert_eq!(plan(&names(&["ctrl", "f22"])), Plan::Unknown);
        assert_eq!(plan(&names(&["ctrl", "capslock"])), Plan::Unknown);
        assert_eq!(map_key("cmd"), Some(Key::Meta));
    }

    #[test]
    fn media_ops_map_to_media_keys() {
        assert_eq!(map_media(MediaOp::PlayPause), Some(Key::MediaPlayPause));
        assert_eq!(map_media(MediaOp::Mute), Some(Key::VolumeMute));
        assert!(map_media(MediaOp::Shuffle).is_none() && map_media(MediaOp::Repeat).is_none());
    }
}
