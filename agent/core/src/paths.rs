use std::path::PathBuf;

/// Config directory: explicit override, then env DECKA_CONFIG_DIR, then `<platform config dir>/Decka`.
pub fn config_dir(override_dir: Option<PathBuf>) -> PathBuf {
    if let Some(dir) = override_dir {
        return dir;
    }
    if let Some(dir) = std::env::var_os("DECKA_CONFIG_DIR") {
        if !dir.is_empty() {
            return PathBuf::from(dir);
        }
    }
    dirs::config_dir().unwrap_or_else(|| PathBuf::from(".")).join("Decka")
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn on_a_mac_the_config_lives_in_application_support() {
        if std::env::var_os("DECKA_CONFIG_DIR").is_some() {
            return; // an explicit folder wins, as on Windows
        }
        let dir = config_dir(None);
        assert!(dir.ends_with("Library/Application Support/Decka"), "{}", dir.display());
    }

    #[test]
    fn an_explicit_folder_wins() {
        assert_eq!(config_dir(Some(PathBuf::from("/tmp/x"))), PathBuf::from("/tmp/x"));
    }
}
