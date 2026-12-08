//! T47.1: the prompt the recognition gets before every command: the name of the assistant and the command words of the
//! phrase table (`Table::stt_prompt`), then what this PC has - the programs, those with a button first; the captions of
//! the user's buttons; what the voice profile corrects (T47.2). At most [`MAX_TOKENS`] tokens; built on the PC and kept
//! until any of it changes.

use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};

/// The longest prompt, in tokens of the recognition (whisper reads at most 224).
pub const MAX_TOKENS: usize = 200;

/// What the prompt is made of.
#[derive(Debug, Clone, Default, Hash)]
pub struct Parts {
    /// `Table::stt_prompt` of the language: "Aisana. Open. Close. ...".
    pub commands: String,
    /// Programs of this PC, the frequent ones (with a button) first.
    pub apps: Vec<String>,
    /// Captions of the user's buttons.
    pub labels: Vec<String>,
    /// What the voice profile says was meant (`corrections[].meant`).
    pub meant: Vec<String>,
}

/// A generous estimate of the tokens of `text` in the vocabulary of whisper, word by word: a token per four Latin
/// letters, per two letters of other alphabets (Cyrillic, Kazakh, Arabic, Devanagari), per Chinese or Japanese sign;
/// every mark one. A space belongs to the word after it.
pub fn tokens(text: &str) -> usize {
    let mut total = 0;
    for word in text.split_whitespace() {
        let (mut ascii, mut other) = (0usize, 0usize);
        for c in word.chars() {
            if c.is_ascii_alphanumeric() {
                ascii += 1;
            } else if c >= '\u{2E80}' && c.is_alphanumeric() {
                total += 1;
            } else if c.is_alphanumeric() {
                other += 1;
            } else {
                total += 1;
            }
        }
        total += ascii.div_ceil(4) + other.div_ceil(2);
    }
    total
}

/// The prompt: the commands first, then the programs, captions and corrections in turn, as long as it fits.
pub fn build(parts: &Parts) -> String {
    let mut out = parts.commands.trim().trim_end_matches('.').to_string();
    let mut seen: Vec<String> = out.split(". ").map(str::to_lowercase).collect();
    // One of each kind in turn: a long list of programs never pushes the captions out.
    let lists = [&parts.meant, &parts.apps, &parts.labels];
    for round in 0..lists.iter().map(|l| l.len()).max().unwrap_or(0) {
        for item in lists.iter().filter_map(|l| l.get(round)) {
            // A sentence of its own, without the marks that end one.
            let item = item.trim().trim_end_matches(['.', '!', '?']).trim();
            if item.is_empty() || seen.contains(&item.to_lowercase()) {
                continue;
            }
            let next = if out.is_empty() { item.to_string() } else { format!("{out}. {item}") };
            if tokens(&next) + 1 > MAX_TOKENS {
                continue;
            }
            seen.push(item.to_lowercase());
            out = next;
        }
    }
    if out.is_empty() {
        out
    } else {
        format!("{out}.")
    }
}

/// The prompt of `parts`, built again only when they changed.
#[derive(Debug, Default)]
pub struct Cache {
    slot: Option<(u64, String)>,
}

impl Cache {
    pub fn get(&mut self, parts: &Parts) -> String {
        let mut hasher = DefaultHasher::new();
        parts.hash(&mut hasher);
        let key = hasher.finish();
        match &self.slot {
            Some((k, prompt)) if *k == key => prompt.clone(),
            _ => {
                let prompt = build(parts);
                self.slot = Some((key, prompt.clone()));
                prompt
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::voice::matcher::Table;

    fn ru() -> Parts {
        Parts {
            commands: Table::parse(crate::voice::host::table_text("ru")).unwrap().stt_prompt(),
            apps: ["Spotify", "Telegram", "Visual Studio Code"].map(String::from).to_vec(),
            labels: ["Стрим", "Тише"].map(String::from).to_vec(),
            meant: vec!["открой".into()],
        }
    }

    #[test]
    fn the_prompt_names_the_programs_and_buttons_of_this_pc_after_the_commands() {
        let prompt = build(&ru());
        assert!(prompt.starts_with("Айсана. "), "{prompt}");
        for word in ["Spotify.", "Telegram.", "Visual Studio Code.", "Стрим."] {
            assert!(prompt.contains(word), "{word}: {prompt}");
        }
        // "Тише" and "открой" are among the commands already.
        assert_eq!(prompt.matches("Тише").count(), 1, "{prompt}");
        assert!(tokens(&prompt) <= MAX_TOKENS);
    }

    #[test]
    fn a_long_list_stays_within_the_limit_in_every_language_and_the_captions_get_their_turn() {
        for lang in ["en", "ru", "es", "de", "fr", "pt", "zh", "hi", "ar", "ja", "kk"] {
            let parts = Parts {
                commands: Table::parse(crate::voice::host::table_text(lang)).unwrap().stt_prompt(),
                apps: (0..300).map(|n| format!("Program number {n}")).collect(),
                labels: vec!["Мой стрим".into()],
                meant: Vec::new(),
            };
            let prompt = build(&parts);
            assert!(tokens(&prompt) <= MAX_TOKENS, "{lang}: {} tokens", tokens(&prompt));
            assert!(prompt.contains("Мой стрим") && prompt.contains("Program number 0"), "{lang}: {prompt}");
            assert!(!prompt.contains("Program number 299"), "{lang}");
        }
    }

    #[test]
    fn the_token_count_is_an_upper_bound() {
        assert_eq!(tokens("Spotify"), 2);
        assert_eq!(tokens("Айсана"), 3);
        assert_eq!(tokens("Open. Close."), 1 + 1 + 2 + 1);
        assert_eq!(tokens("打开计算器"), 5);
    }

    #[test]
    fn the_cache_builds_again_only_when_something_changed() {
        let mut cache = Cache::default();
        let mut parts = ru();
        let first = cache.get(&parts);
        assert_eq!(cache.get(&parts), first);
        parts.apps.push("Discord".into());
        assert!(cache.get(&parts).contains("Discord."));
    }
}
