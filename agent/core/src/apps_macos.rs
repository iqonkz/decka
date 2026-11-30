//! Programs of a Mac for the "Choose installed app" picker and their icons (TASKS.md TM.2): the `.app` bundles of
//! `/Applications`, `~/Applications` and `/System/Applications` (and their `Utilities`). Name and bundle id come from
//! `Contents/Info.plist`; the icon is the `.icns` of the bundle turned into PNG by `sips`, which every Mac has.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use crate::installed::{sort_by_name, InstalledApp, MAX_APPS};

/// Side of the icon in the list, as on Windows.
const LIST_ICON_SIDE: u32 = 32;
/// Threads that turn icons into PNG at once.
const ICON_THREADS: usize = 8;
const SIPS: &str = "/usr/bin/sips";

/// The folders looked through, in order; a bundle id found earlier wins.
fn folders() -> Vec<PathBuf> {
    let mut list = vec![PathBuf::from("/Applications"), PathBuf::from("/Applications/Utilities")];
    if let Some(home) = dirs::home_dir() {
        list.push(home.join("Applications"));
    }
    list.push(PathBuf::from("/System/Applications"));
    list.push(PathBuf::from("/System/Applications/Utilities"));
    list
}

fn info_of(app: &Path) -> Option<plist::Dictionary> {
    plist::Value::from_file(app.join("Contents/Info.plist")).ok()?.into_dictionary()
}

fn text<'a>(info: &'a plist::Dictionary, key: &str) -> Option<&'a str> {
    info.get(key)?.as_string().map(str::trim).filter(|s| !s.is_empty())
}

/// The name shown for a bundle: `CFBundleDisplayName`, else `CFBundleName`, else the folder name without `.app`.
pub fn display_name(app: &Path, info: &plist::Dictionary) -> String {
    text(info, "CFBundleDisplayName")
        .or_else(|| text(info, "CFBundleName"))
        .map(str::to_string)
        .unwrap_or_else(|| crate::installed::stem_of(&app.to_string_lossy()))
}

/// The `.icns` file of a bundle (`CFBundleIconFile`, the extension may be left out).
pub fn icon_file(app: &Path, info: &plist::Dictionary) -> Option<PathBuf> {
    let name = text(info, "CFBundleIconFile")?;
    let file = if name.ends_with(".icns") { name.to_string() } else { format!("{name}.icns") };
    let path = app.join("Contents/Resources").join(file);
    path.is_file().then_some(path)
}

/// One picker entry of a bundle; `None` for a folder that is no application (no `Info.plist`, no bundle id).
pub fn app_entry(app: &Path, info: &plist::Dictionary) -> Option<(String, InstalledApp)> {
    let id = text(info, "CFBundleIdentifier")?.to_string();
    let entry = InstalledApp { name: display_name(app, info), program: app.to_string_lossy().into_owned(), args: Vec::new(), cwd: None, icon: None };
    Some((id, entry))
}

fn bundles_in(folder: &Path) -> Vec<PathBuf> {
    let Ok(read) = std::fs::read_dir(folder) else { return Vec::new() };
    let mut found: Vec<PathBuf> = read.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "app") && p.is_dir()).collect();
    found.sort();
    found
}

/// PNG of `icns` scaled to `side`; `sips` writes it into a temporary file that is removed at once.
pub fn icns_png(icns: &Path, side: u32) -> Result<Vec<u8>, String> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let out = std::env::temp_dir().join(format!("decka-icon-{}-{}.png", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed)));
    let status = Command::new(SIPS)
        .args(["-s", "format", "png", "-Z", &side.to_string()])
        .arg(icns)
        .arg("--out")
        .arg(&out)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|e| format!("cannot run sips: {e}"))?;
    let png = std::fs::read(&out);
    let _ = std::fs::remove_file(&out);
    if !status.success() {
        return Err("The icon of this program cannot be read".to_string());
    }
    png.map_err(|e| format!("cannot read the icon: {e}"))
}

fn list_icon(app: &Path) -> Option<String> {
    let icns = icon_file(app, &info_of(app)?)?;
    icns_png(&icns, LIST_ICON_SIDE).ok().map(|png| format!("data:image/png;base64,{}", STANDARD.encode(png)))
}

/// Every application once (by bundle id), sorted by name, with list icons; slow (seconds): call it off the UI thread.
pub fn scan() -> Vec<InstalledApp> {
    let mut seen = HashSet::new();
    let mut apps: Vec<InstalledApp> = Vec::new();
    for folder in folders() {
        for bundle in bundles_in(&folder) {
            let Some((id, entry)) = info_of(&bundle).and_then(|info| app_entry(&bundle, &info)) else { continue };
            if seen.insert(id) {
                apps.push(entry);
            }
        }
    }
    sort_by_name(&mut apps);
    apps.truncate(MAX_APPS);
    let chunk = apps.len().div_ceil(ICON_THREADS).max(1);
    std::thread::scope(|scope| {
        for part in apps.chunks_mut(chunk) {
            scope.spawn(move || {
                for app in part {
                    app.icon = list_icon(Path::new(&app.program));
                }
            });
        }
    });
    apps
}

/// What the picker shows for one `.app` chosen by the user (PROTOCOL.md 9, `describe_program`).
pub fn describe(path: &str) -> Result<InstalledApp, String> {
    let app = Path::new(path);
    if !path.ends_with(".app") || !app.is_dir() {
        return Err("Choose an application (.app)".to_string());
    }
    let info = info_of(app).ok_or("This is not an application")?;
    let (_, mut entry) = app_entry(app, &info).ok_or("This is not an application")?;
    entry.icon = list_icon(app);
    Ok(entry)
}

/// The icon of an `.app` at `side` px for a button.
pub fn program_png(path: &str, side: u32) -> Result<Vec<u8>, String> {
    let app = Path::new(path);
    let info = info_of(app).ok_or("This is not an application")?;
    let icns = icon_file(app, &info).ok_or("This program has no icon file")?;
    icns_png(&icns, side)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bundle(dir: &Path, folder: &str, pairs: &[(&str, &str)]) -> (PathBuf, plist::Dictionary) {
        let app = dir.join(folder);
        std::fs::create_dir_all(app.join("Contents/Resources")).unwrap();
        let mut info = plist::Dictionary::new();
        for (k, v) in pairs {
            info.insert((*k).into(), (*v).into());
        }
        plist::Value::Dictionary(info.clone()).to_file_binary(app.join("Contents/Info.plist")).unwrap();
        (app, info)
    }

    #[test]
    fn the_name_prefers_the_display_name_then_the_bundle_name_then_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let (app, info) = bundle(dir.path(), "Code.app", &[("CFBundleIdentifier", "com.microsoft.VSCode"), ("CFBundleName", "Code"), ("CFBundleDisplayName", "Visual Studio Code")]);
        assert_eq!(display_name(&app, &info), "Visual Studio Code");
        let (app, info) = bundle(dir.path(), "Notes.app", &[("CFBundleIdentifier", "com.apple.Notes"), ("CFBundleName", "Notes")]);
        assert_eq!(display_name(&app, &info), "Notes");
        let (app, info) = bundle(dir.path(), "Bare Tool.app", &[("CFBundleIdentifier", "x.bare"), ("CFBundleName", "  ")]);
        assert_eq!(display_name(&app, &info), "Bare Tool");
    }

    #[test]
    fn a_binary_info_plist_gives_the_bundle_id_and_the_path_is_the_program() {
        let dir = tempfile::tempdir().unwrap();
        let (app, _) = bundle(dir.path(), "Safari.app", &[("CFBundleIdentifier", "com.apple.Safari"), ("CFBundleName", "Safari")]);
        let info = info_of(&app).unwrap();
        let (id, entry) = app_entry(&app, &info).unwrap();
        assert_eq!(id, "com.apple.Safari");
        assert_eq!(entry.program, app.to_string_lossy());
        assert!(entry.args.is_empty() && entry.cwd.is_none());
        assert_eq!(crate::actions::process::bundle_id(&app).as_deref(), Some("com.apple.Safari"));
    }

    #[test]
    fn a_folder_without_a_bundle_id_is_no_application() {
        let dir = tempfile::tempdir().unwrap();
        let (app, info) = bundle(dir.path(), "Half.app", &[("CFBundleName", "Half")]);
        assert!(app_entry(&app, &info).is_none());
        assert!(describe(&app.to_string_lossy()).is_err());
        assert!(describe("/bin/ls").is_err());
    }

    #[test]
    fn the_icon_file_may_be_named_without_its_extension() {
        let dir = tempfile::tempdir().unwrap();
        let (app, info) = bundle(dir.path(), "Pic.app", &[("CFBundleIdentifier", "x.pic"), ("CFBundleIconFile", "AppIcon")]);
        assert_eq!(icon_file(&app, &info), None, "no file on disk yet");
        std::fs::write(app.join("Contents/Resources/AppIcon.icns"), b"icns").unwrap();
        assert_eq!(icon_file(&app, &info), Some(app.join("Contents/Resources/AppIcon.icns")));
    }

    /// The real folders of this Mac: Finder-like system apps are always there.
    #[test]
    fn the_system_applications_are_listed_once_with_icons() {
        let apps = scan();
        let calculator: Vec<&InstalledApp> = apps.iter().filter(|a| a.program == "/System/Applications/Calculator.app").collect();
        assert_eq!(calculator.len(), 1, "Calculator once");
        assert!(calculator[0].icon.as_deref().is_some_and(|i| i.starts_with("data:image/png;base64,")), "with its icon");
        assert!(apps.len() <= MAX_APPS);
    }
}
