//! What the agent says when a feature has no implementation on this system yet (macOS stage 1).

/// The error text of a feature that is not there on a Mac; the settings window and the phone show it through
/// `t("press.not_on_mac")` (`ui/src/look.ts` recognises the text at the end of an `ACTION_FAILED` message).
pub const UNAVAILABLE: &str = "Not available on Mac";

/// A key action on a Mac without the Accessibility permission; shown through `t("press.mac_access")`.
pub const NEED_ACCESS: &str = "Allow Decka to control this Mac";

/// Whether key actions wait for the Accessibility permission of macOS; never on Windows.
pub fn control_permission_missing() -> bool {
    #[cfg(target_os = "macos")]
    return !crate::actions::macos::may_control();
    #[cfg(not(target_os = "macos"))]
    false
}

/// Opens System Settings → Privacy & Security → Accessibility (a Mac only).
pub fn open_control_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return crate::actions::macos::open_access_settings();
    #[cfg(not(target_os = "macos"))]
    Err(UNAVAILABLE.to_string())
}
