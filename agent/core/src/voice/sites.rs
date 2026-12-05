//! M50 (DATA_MODEL.md 12.5a): popular sites by their spoken names, shared by all languages
//! (`shared/voice/sites.json`). "Open {name}" opens the installed program first, else the site of this table.

use serde::Deserialize;
use std::sync::OnceLock;

#[derive(Deserialize)]
struct Site {
    domain: String,
    names: Vec<String>,
}

#[derive(Deserialize)]
struct Sites {
    sites: Vec<Site>,
}

fn table() -> &'static [Site] {
    static TABLE: OnceLock<Vec<Site>> = OnceLock::new();
    TABLE.get_or_init(|| serde_json::from_str::<Sites>(include_str!("../../../../shared/voice/sites.json")).map(|s| s.sites).unwrap_or_default())
}

/// A name as it is compared: lower case, letters and digits only, no spaces ("Chat GPT" is "chatgpt").
fn key(name: &str) -> String {
    name.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect()
}

/// The address of the site with this spoken name, if the table has one.
pub fn url_of(name: &str) -> Option<String> {
    let k = key(name);
    if k.is_empty() {
        return None;
    }
    table().iter().find(|s| s.names.iter().any(|n| key(n) == k)).map(|s| format!("https://{}", s.domain))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_table_has_forty_sites_with_their_local_names() {
        assert!(table().len() >= 40, "{}", table().len());
        assert!(table().iter().all(|s| !s.names.is_empty() && !s.domain.contains(' ') && !s.domain.starts_with("http")));
        assert_eq!(url_of("YouTube").as_deref(), Some("https://youtube.com"));
        assert_eq!(url_of("ютуб").as_deref(), Some("https://youtube.com"));
        assert_eq!(url_of("Chat GPT").as_deref(), Some("https://chatgpt.com"));
        assert_eq!(url_of("википедия").as_deref(), Some("https://wikipedia.org"));
        assert_eq!(url_of("哔哩哔哩").as_deref(), Some("https://bilibili.com"));
        assert_eq!(url_of("notepad"), None);
        assert_eq!(url_of(""), None);
        // No name is given to two sites.
        let mut seen = std::collections::HashMap::new();
        for s in table() {
            for n in &s.names {
                if let Some(other) = seen.insert(key(n), &s.domain).filter(|d| *d != &s.domain) {
                    panic!("{n}: {other} and {}", s.domain);
                }
            }
        }
    }
}
