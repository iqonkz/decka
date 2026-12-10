//! T54.6 (DATA_MODEL.md 13.1 "Удержание клавиши"): "Hold to talk" for commands and for dictation. The chord starts the
//! listening when it is pressed (as before); with "Hold" its release ends the recording at once, without waiting for
//! the silence. A release sooner than `HOLD_TAP_MS` is an ordinary press: the recording goes on until the silence. A
//! release after the recording has already ended (the phrase is being recognised) changes nothing. The keyboard hook
//! (`winkeys`) only looks at the keys; every key goes on to the program that has the focus.

/// A release sooner than this after the press is an ordinary press.
pub const HOLD_TAP_MS: u64 = 300;

const MOD_ALT: u32 = 0x0001;
const MOD_CONTROL: u32 = 0x0002;
const MOD_SHIFT: u32 = 0x0004;
const MOD_WIN: u32 = 0x0008;

/// The modifier flag (`hotkey::Chord::mods`) of a virtual key, if it is a modifier.
fn modifier(vk: u32) -> Option<u32> {
    match vk {
        0x11 | 0xA2 | 0xA3 => Some(MOD_CONTROL),
        0x12 | 0xA4 | 0xA5 => Some(MOD_ALT),
        0x10 | 0xA0 | 0xA1 => Some(MOD_SHIFT),
        0x5B | 0x5C => Some(MOD_WIN),
        _ => None,
    }
}

/// What a release means for the recording.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Release {
    /// Held long enough while the PC listens: the recording ends now.
    EndRecording,
    /// A short press: nothing changes, the recording ends on silence as after any press.
    Tap,
    /// The recording had already ended (or never began): nothing to do.
    Ignore,
}

/// The rule of a release: how long the chord was held and whether the PC still records the phrase.
pub fn on_release(held_ms: u64, recording: bool) -> Release {
    if held_ms < HOLD_TAP_MS {
        Release::Tap
    } else if recording {
        Release::EndRecording
    } else {
        Release::Ignore
    }
}

/// Follows one chord through the key events of the hook: when it went down, and how long it was held at its release.
#[derive(Debug, Clone, PartialEq)]
pub struct HoldWatch {
    mods: u32,
    vk: u32,
    /// The modifiers that are down now.
    down_mods: u32,
    main_down: bool,
    pressed_at: Option<u64>,
}

impl HoldWatch {
    pub fn new(mods: u32, vk: u32) -> HoldWatch {
        HoldWatch { mods, vk, down_mods: 0, main_down: false, pressed_at: None }
    }

    /// One key event (`t_ms` from any fixed point). `Some(held_ms)` when the held chord was let go: its main key or
    /// one of its modifiers went up.
    pub fn feed(&mut self, vk: u32, down: bool, t_ms: u64) -> Option<u64> {
        if let Some(flag) = modifier(vk) {
            if down {
                self.down_mods |= flag;
            } else {
                self.down_mods &= !flag;
            }
        } else if vk == self.vk {
            self.main_down = down;
        }
        let whole = self.main_down && self.down_mods & self.mods == self.mods;
        match (self.pressed_at, whole) {
            // Auto-repeat of a held key does not press it again.
            (None, true) if down => {
                self.pressed_at = Some(t_ms);
                None
            }
            (Some(at), false) => {
                self.pressed_at = None;
                Some(t_ms.saturating_sub(at))
            }
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SPACE: u32 = 0x20;
    const CTRL_ALT: u32 = MOD_CONTROL | MOD_ALT;

    /// Ctrl+Alt+Space down at `at`, the Space up after `held` ms.
    fn press(w: &mut HoldWatch, at: u64, held: u64) -> Option<u64> {
        assert_eq!(w.feed(0xA2, true, at), None);
        assert_eq!(w.feed(0xA4, true, at + 5), None);
        assert_eq!(w.feed(SPACE, true, at + 10), None);
        // Auto-repeat while it is held.
        assert_eq!(w.feed(SPACE, true, at + 10 + held / 2), None);
        let released = w.feed(SPACE, false, at + 10 + held);
        w.feed(0xA4, false, at + 20 + held);
        w.feed(0xA2, false, at + 25 + held);
        released
    }

    #[test]
    fn pressed_held_and_released_ends_the_recording() {
        let mut w = HoldWatch::new(CTRL_ALT, SPACE);
        let held = press(&mut w, 1000, 1800).expect("a release");
        assert_eq!(held, 1800);
        assert_eq!(on_release(held, true), Release::EndRecording);
    }

    #[test]
    fn a_short_press_is_an_ordinary_press() {
        let mut w = HoldWatch::new(CTRL_ALT, SPACE);
        let held = press(&mut w, 0, 120).expect("a release");
        assert_eq!(on_release(held, true), Release::Tap);
        assert_eq!(on_release(HOLD_TAP_MS - 1, true), Release::Tap);
        assert_eq!(on_release(HOLD_TAP_MS, true), Release::EndRecording);
    }

    #[test]
    fn a_release_in_the_middle_of_the_recognition_changes_nothing() {
        let mut w = HoldWatch::new(CTRL_ALT, SPACE);
        let held = press(&mut w, 0, 2500).expect("a release");
        assert_eq!(on_release(held, false), Release::Ignore);
    }

    #[test]
    fn letting_go_of_a_modifier_first_is_a_release_and_other_keys_are_not_the_chord() {
        let mut w = HoldWatch::new(CTRL_ALT, SPACE);
        w.feed(0x11, true, 0);
        w.feed(0x12, true, 1);
        w.feed(SPACE, true, 2);
        assert_eq!(w.feed(0x12, false, 700), Some(698), "Alt up first");
        assert_eq!(w.feed(SPACE, false, 710), None, "released once");
        // Space alone, or Ctrl+Space, is not the chord.
        let mut w = HoldWatch::new(CTRL_ALT, SPACE);
        assert_eq!((w.feed(SPACE, true, 0), w.feed(SPACE, false, 900)), (None, None));
        assert_eq!((w.feed(0x11, true, 1000), w.feed(SPACE, true, 1001), w.feed(SPACE, false, 2000)), (None, None, None));
    }
}
