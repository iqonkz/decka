//! What the agent says when a feature has no implementation on this system yet (macOS stage 1).

/// The error text of a feature that is not there on a Mac; the settings window and the phone show it through
/// `t("press.not_on_mac")` (`ui/src/look.ts` recognises the text at the end of an `ACTION_FAILED` message).
pub const UNAVAILABLE: &str = "Not available on Mac";
