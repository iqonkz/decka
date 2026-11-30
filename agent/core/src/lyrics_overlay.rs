//! The lyrics window on the PC (0.30, DESIGN.md 4.17, DATA_MODEL.md 14): when it is shown and which two lines it carries.
//! Pure functions over the sections that already exist (`media`, `lyrics`, `layout`): no network, no new data. The window
//! itself lives in the Tauri crate; the rules are here so they can be tested without a screen.

use serde_json::{json, Value};

/// A paused song keeps the window this long, then it goes away (DESIGN.md 4.17).
pub const PAUSE_HIDE_MS: u64 = 3_000;

/// `config.media.lyrics.pcOverlay`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PcOverlay {
    Off,
    Auto,
    Always,
}

impl PcOverlay {
    /// Absent or unknown values mean `Auto`.
    pub fn parse(value: Option<&str>) -> PcOverlay {
        match value {
            Some("off") => PcOverlay::Off,
            Some("always") => PcOverlay::Always,
            _ => PcOverlay::Auto,
        }
    }

    /// A value a command may set: exactly one of the three names (`parse` is lenient, for a hand-edited file).
    pub fn named(value: &str) -> Option<PcOverlay> {
        [PcOverlay::Off, PcOverlay::Auto, PcOverlay::Always].into_iter().find(|m| m.as_str() == value)
    }

    pub fn as_str(self) -> &'static str {
        match self {
            PcOverlay::Off => "off",
            PcOverlay::Auto => "auto",
            PcOverlay::Always => "always",
        }
    }
}

/// Everything the decision depends on.
#[derive(Debug, Clone, Copy)]
pub struct Inputs {
    pub mode: PcOverlay,
    /// `media.lyrics.enabled`: the overlay is part of the lyrics feature, off with it.
    pub lyrics_enabled: bool,
    /// There are synced lyrics for the current track (plain text is never shown on the PC).
    pub synced: bool,
    pub playing: bool,
    /// How long the song has been paused (0 while it plays).
    pub paused_for_ms: u64,
    /// A full-screen program (game, video) is in the foreground.
    pub fullscreen: bool,
}

/// The mode after "show" or "hide the words" (T38.F), as the "Text" button of the island switches it: hidden is `off`,
/// shown again is the mode it had (`pinned`: `always`), and words that are on stay as they are.
pub fn switched(now: PcOverlay, pinned: bool, show: bool) -> PcOverlay {
    match (show, now) {
        (false, _) => PcOverlay::Off,
        (true, PcOverlay::Off) if pinned => PcOverlay::Always,
        (true, PcOverlay::Off) => PcOverlay::Auto,
        (true, on) => on,
    }
}

/// Whether the window is on screen.
pub fn visible(i: &Inputs) -> bool {
    if i.mode == PcOverlay::Off || !i.lyrics_enabled || !i.synced {
        return false;
    }
    // Always (T35.8, "pinned"): as long as the player has the synced song, paused too, over full-screen programs as well.
    if i.mode == PcOverlay::Always {
        return true;
    }
    // Auto: a full-screen program (game, video) hides it; a paused song keeps it for 3 s, then it goes.
    if i.fullscreen {
        return false;
    }
    i.playing || i.paused_for_ms < PAUSE_HIDE_MS
}

/// Whether the island keeps the player of a song: while it plays and for `linger_ms` of a pause; pinned words (`always`)
/// keep it as long as the player's session lives (T35.8). `off` hides only the words, not the player.
pub fn song_stays(mode: PcOverlay, playing: bool, paused_for_ms: u64, linger_ms: u64) -> bool {
    playing || mode == PcOverlay::Always || paused_for_ms < linger_ms
}

/// The words of the island at this moment.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Words {
    pub prev: Option<String>,
    pub current: Option<String>,
    pub next: Option<String>,
    /// Until the first line of the song; `None` once it has started.
    pub first_in_ms: Option<u64>,
}

/// The `lyrics` of the island: whether the song plays, the state of the lookup (`ready`: synced words exist) and the
/// words - none of them while they are hidden (`off`).
pub fn island_lyrics(mode: PcOverlay, playing: bool, status: &str, words: Option<&Words>) -> Value {
    match words.filter(|_| mode != PcOverlay::Off) {
        Some(w) => json!({ "playing": playing, "status": status, "prev": w.prev, "current": w.current, "next": w.next, "firstLineInMs": w.first_in_ms }),
        None => json!({ "playing": playing, "status": status }),
    }
}

/// Whether a full-screen program (game, video, presentation) owns the screen: Windows' own answer to "may I show a
/// notification now" (`SHQueryUserNotificationState`), the same one toasts obey. Not on Windows: `false`.
#[cfg(windows)]
pub fn foreground_is_fullscreen() -> bool {
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN};
    // SAFETY: a plain query without arguments other than the result slot.
    match unsafe { SHQueryUserNotificationState() } {
        Ok(state) => state == QUNS_BUSY || state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE,
        Err(_) => false,
    }
}

#[cfg(not(windows))]
pub fn foreground_is_fullscreen() -> bool {
    false
}

/// The current line and the next one at `position_ms` (the song position plus the per-track shift). Before the first
/// line there is no current line, only the next one.
pub fn two_lines(lines: &[(u64, String)], position_ms: i64) -> (Option<String>, Option<String>) {
    let mut current: Option<usize> = None;
    for (n, (t, _)) in lines.iter().enumerate() {
        if (*t as i64) <= position_ms {
            current = Some(n);
        } else {
            break;
        }
    }
    let next_index = current.map_or(0, |n| n + 1);
    let text = |n: usize| lines.get(n).map(|(_, s)| s.clone()).filter(|s| !s.trim().is_empty());
    (current.and_then(text), text(next_index))
}

/// The sung line before the current one at `position_ms` (T28.5b); `None` up to the first line. Taken from the song, so
/// it is right after a jump too.
pub fn previous_line(lines: &[(u64, String)], position_ms: i64) -> Option<String> {
    let started = lines.iter().take_while(|(t, _)| (*t as i64) <= position_ms).count();
    lines[..started.saturating_sub(1)].iter().rev().map(|(_, s)| s).find(|s| !s.trim().is_empty()).cloned()
}

/// The synced lines of a `lyrics` section value: `(t, text)` in ms; `None` for plain text or no lyrics.
/// Milliseconds until the first sung line (T26.F.10): `Some` only before it, `None` once it has started.
pub fn ms_until_first_line(lines: &[(u64, String)], position_ms: i64) -> Option<u64> {
    let first = lines.iter().find(|(_, s)| !s.trim().is_empty())?.0 as i64;
    (position_ms < first).then(|| (first - position_ms.max(0)) as u64)
}

pub fn synced_lines(lyrics: &Value) -> Option<Vec<(u64, String)>> {
    if lyrics.get("synced").and_then(Value::as_bool) != Some(true) {
        return None;
    }
    let lines: Vec<(u64, String)> = lyrics
        .get("lines")?
        .as_array()?
        .iter()
        .filter_map(|l| Some((l.get("t")?.as_u64()?, l.get("text")?.as_str()?.to_string())))
        .collect();
    (!lines.is_empty()).then_some(lines)
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_time_to_the_first_line_counts_down_and_ends() {
        let lines = vec![(0, "  ".to_string()), (12_000, "first".to_string()), (15_000, "second".to_string())];
        assert_eq!(ms_until_first_line(&lines, 0), Some(12_000));
        assert_eq!(ms_until_first_line(&lines, 5_000), Some(7_000));
        assert_eq!(ms_until_first_line(&lines, 12_000), None);
        assert_eq!(ms_until_first_line(&[], 0), None);
    }

    use super::*;

    fn base() -> Inputs {
        Inputs {
            mode: PcOverlay::Auto,
            lyrics_enabled: true,
            synced: true,
            playing: true,
            paused_for_ms: 0,
            fullscreen: false,
        }
    }

    #[test]
    fn hide_and_show_switch_the_mode_the_button_of_the_island_switches() {
        use PcOverlay::{Always, Auto, Off};
        for now in [Off, Auto, Always] {
            assert_eq!(switched(now, false, false), Off);
        }
        assert_eq!((switched(Off, false, true), switched(Off, true, true)), (Auto, Always));
        assert_eq!((switched(Auto, true, true), switched(Always, false, true)), (Auto, Always));
        assert!(!visible(&Inputs { mode: switched(Auto, false, false), ..base() }));
        assert!(visible(&Inputs { mode: switched(Off, false, true), ..base() }));
    }

    #[test]
    fn unknown_or_absent_mode_is_auto() {
        assert_eq!(PcOverlay::parse(None), PcOverlay::Auto);
        assert_eq!(PcOverlay::parse(Some("sometimes")), PcOverlay::Auto);
        assert_eq!(PcOverlay::parse(Some("")), PcOverlay::Auto);
        assert_eq!(PcOverlay::parse(Some("off")), PcOverlay::Off);
        assert_eq!(PcOverlay::parse(Some("always")), PcOverlay::Always);
        assert_eq!(PcOverlay::parse(Some("auto")), PcOverlay::Auto);
    }

    #[test]
    fn off_never_shows() {
        assert!(!visible(&Inputs { mode: PcOverlay::Off, ..base() }));
    }

    #[test]
    fn needs_the_lyrics_feature_and_synced_text() {
        assert!(visible(&base()));
        assert!(!visible(&Inputs { lyrics_enabled: false, ..base() }));
        assert!(!visible(&Inputs { synced: false, ..base() }));
        assert!(!visible(&Inputs { synced: false, mode: PcOverlay::Always, ..base() }));
    }

    #[test]
    fn fullscreen_program_hides_auto_only() {
        assert!(!visible(&Inputs { fullscreen: true, ..base() }));
        assert!(visible(&Inputs { fullscreen: true, mode: PcOverlay::Always, ..base() }));
    }

    #[test]
    fn pause_keeps_the_window_for_three_seconds() {
        assert!(visible(&Inputs { playing: false, paused_for_ms: 2_999, ..base() }));
        assert!(!visible(&Inputs { playing: false, paused_for_ms: 3_000, ..base() }));
    }

    /// T35.8: pinned words stay through a pause of any length, and so does the player.
    #[test]
    fn always_stays_on_a_pause() {
        let paused = Inputs { playing: false, paused_for_ms: 60 * 60 * 1000, mode: PcOverlay::Always, ..base() };
        assert!(visible(&paused));
        assert!(visible(&Inputs { fullscreen: true, ..paused }));
        assert!(!visible(&Inputs { mode: PcOverlay::Off, ..paused }));
        assert!(!visible(&Inputs { synced: false, ..paused }));
        assert!(song_stays(PcOverlay::Always, false, 60 * 60 * 1000, 5_000));
        for mode in [PcOverlay::Auto, PcOverlay::Off] {
            assert!(song_stays(mode, true, 0, 5_000) && song_stays(mode, false, 4_999, 5_000), "{mode:?}");
            assert!(!song_stays(mode, false, 5_000, 5_000), "{mode:?}");
        }
    }

    /// T35.8: `off` takes the words away and keeps the state the player and its "Text" button need.
    #[test]
    fn off_has_no_words_on_the_island() {
        let words = Words { prev: Some("a".into()), current: Some("b".into()), next: Some("c".into()), first_in_ms: None };
        assert_eq!(island_lyrics(PcOverlay::Off, true, "ready", Some(&words)), json!({ "playing": true, "status": "ready" }));
        assert_eq!(island_lyrics(PcOverlay::Auto, false, "ready", Some(&words)), json!({ "playing": false, "status": "ready", "prev": "a", "current": "b", "next": "c", "firstLineInMs": null }));
        assert_eq!(island_lyrics(PcOverlay::Always, true, "none", None), json!({ "playing": true, "status": "none" }));
    }

    #[test]
    fn a_command_takes_the_three_names_only() {
        assert_eq!([PcOverlay::named("off"), PcOverlay::named("auto"), PcOverlay::named("always")], [Some(PcOverlay::Off), Some(PcOverlay::Auto), Some(PcOverlay::Always)]);
        assert_eq!([PcOverlay::named(""), PcOverlay::named("Off"), PcOverlay::named("pinned")], [None, None, None]);
    }

    #[test]
    fn auto_and_always_show_while_a_synced_song_plays() {
        assert!(visible(&base()));
        assert!(visible(&Inputs { mode: PcOverlay::Always, ..base() }));
    }

    #[test]
    fn two_lines_follow_the_position_and_the_shift() {
        let lines = vec![(1_000, "one".to_string()), (5_000, "two".to_string()), (9_000, "three".to_string())];
        assert_eq!(two_lines(&lines, 0), (None, Some("one".into())));
        assert_eq!(two_lines(&lines, 1_000), (Some("one".into()), Some("two".into())));
        assert_eq!(two_lines(&lines, 4_999), (Some("one".into()), Some("two".into())));
        assert_eq!(two_lines(&lines, 5_000 + 500), (Some("two".into()), Some("three".into())));
        assert_eq!(two_lines(&lines, 60_000), (Some("three".into()), None));
        // A shift of the track moves the position the same way the phone does.
        assert_eq!(two_lines(&lines, 4_600 + 500), (Some("two".into()), Some("three".into())));
    }

    #[test]
    fn the_previous_line_follows_the_position_also_after_a_jump() {
        let lines = vec![(1_000, "one".to_string()), (5_000, "".to_string()), (7_000, "two".to_string()), (9_000, "three".to_string())];
        assert_eq!(previous_line(&lines, 0), None);
        assert_eq!(previous_line(&lines, 1_500), None, "the first line has nothing before it");
        assert_eq!(previous_line(&lines, 7_200), Some("one".into()), "an empty line is passed over");
        assert_eq!(previous_line(&lines, 60_000), Some("two".into()));
        assert_eq!(previous_line(&lines, 1_100), None, "after a jump back");
        assert_eq!(previous_line(&[], 5), None);
    }

    #[test]
    fn empty_lines_are_skipped_not_shown() {
        let lines = vec![(1_000, "".to_string()), (5_000, "two".to_string())];
        assert_eq!(two_lines(&lines, 2_000), (None, Some("two".into())));
    }

    #[test]
    fn only_synced_sections_give_lines() {
        let synced = json!({ "trackKey": "k", "synced": true, "offsetMs": 0, "lines": [{ "t": 1000, "text": "a" }, { "t": 2000, "text": "b" }] });
        assert_eq!(synced_lines(&synced), Some(vec![(1000, "a".into()), (2000, "b".into())]));
        let plain = json!({ "trackKey": "k", "synced": false, "offsetMs": 0, "lines": [{ "text": "a" }] });
        assert_eq!(synced_lines(&plain), None);
        assert_eq!(synced_lines(&Value::Null), None);
    }
}
