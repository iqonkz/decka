//! T38.F: a program name as it was heard, found among the programs of this PC: any case, Cyrillic written for Latin and
//! the other way round, the letters the recognition gets wrong. Pure functions only.

use super::matcher::tokens;

/// A longer phrase is not the name of a program.
const MAX_SPOKEN_WORDS: usize = 5;
/// Readings this close to the best one (share of the name that differs) are offered together.
const TIE: f64 = 0.08;
/// What a name costs when only a part of it was said ("chrome" of "Google Chrome").
const PART: f64 = 0.05;

/// Cyrillic (Russian and Kazakh) in Latin letters.
fn latin(c: char) -> Option<&'static str> {
    Some(match c {
        'а' | 'ә' => "a", 'б' => "b", 'в' => "v", 'г' | 'ғ' => "g", 'д' => "d", 'е' | 'э' => "e", 'ё' => "io", 'ж' => "zh",
        'з' => "z", 'и' | 'й' | 'ы' | 'і' => "i", 'к' | 'қ' => "k", 'л' => "l", 'м' => "m", 'н' | 'ң' => "n", 'о' | 'ө' => "o",
        'п' => "p", 'р' => "r", 'с' => "s", 'т' => "t", 'у' | 'ұ' | 'ү' => "u", 'ф' => "f", 'х' | 'һ' => "h", 'ц' => "ts",
        'ч' => "ch", 'ш' | 'щ' => "sh", 'ъ' | 'ь' => "", 'ю' => "iu", 'я' => "ia",
        'á' | 'à' | 'â' | 'ã' | 'ä' => "a", 'é' | 'è' | 'ê' | 'ë' => "e", 'í' | 'ì' | 'î' | 'ï' => "i",
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => "o", 'ú' | 'ù' | 'û' | 'ü' => "u", 'ç' => "s", 'ñ' => "n",
        _ => return None,
    })
}

/// A word as it sounds, roughly the same for both alphabets: "Spotify" and "спотифай" are "spotifi".
fn fold(word: &str) -> String {
    let mut s = String::new();
    for c in word.chars() {
        match latin(c) {
            Some(l) => s.push_str(l),
            None => s.push(c),
        }
    }
    for (from, to) in [("wh", "v"), ("ph", "f"), ("ck", "k"), ("ch", "h"), ("ce", "se"), ("ci", "si"), ("cy", "si"), ("c", "k"), ("q", "k"), ("x", "ks"), ("w", "v"), ("y", "i")] {
        s = s.replace(from, to);
    }
    // A silent "e" at the end of an English word.
    if s.len() >= 4 && s.ends_with('e') {
        s.pop();
    }
    for (from, to) in [("ea", "i"), ("ee", "i"), ("oo", "u"), ("ou", "u"), ("ai", "i"), ("ei", "i"), ("ae", "i")] {
        s = s.replace(from, to);
    }
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        if c.is_ascii_digit() || !out.ends_with(c) {
            out.push(c);
        }
    }
    out
}

fn distance(a: &[char], b: &[char]) -> usize {
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, x) in a.iter().enumerate() {
        let mut diagonal = row[0];
        row[0] = i + 1;
        for (j, y) in b.iter().enumerate() {
            let next = (diagonal + usize::from(x != y)).min(row[j] + 1).min(row[j + 1] + 1);
            diagonal = row[j + 1];
            row[j + 1] = next;
        }
    }
    row[b.len()]
}

/// Letters that may be wrong in a name of `len` letters: a short name is not guessed.
fn allowed(len: usize) -> usize {
    match len {
        0..=3 => 0,
        4..=5 => 1,
        6..=9 => 2,
        _ => 3,
    }
}

/// The ways a known name may be said, each with its cost: whole, with the first words as initials ("VS Code"), or a part.
fn readings(name: &str) -> Vec<(Vec<char>, f64)> {
    let words: Vec<String> = tokens(name).iter().map(|w| fold(w)).filter(|w| !w.is_empty()).collect();
    let mut out: Vec<(Vec<char>, f64)> = vec![(words.concat().chars().collect(), 0.0)];
    for k in 2..words.len() {
        let initials: String = words[..k].iter().filter_map(|w| w.chars().next()).collect();
        out.push((format!("{initials}{}", words[k..].concat()).chars().collect(), 0.0));
    }
    for size in 1..words.len() {
        for part in words.windows(size) {
            let joined = part.concat();
            if joined.chars().count() >= 4 {
                out.push((joined.chars().collect(), PART));
            }
        }
    }
    out
}

/// Indices of the names that are closest to what was said; empty when none is close enough.
pub fn closest<'a>(spoken: &str, names: impl Iterator<Item = &'a str>) -> Vec<usize> {
    let words = tokens(spoken);
    if words.is_empty() || words.len() > MAX_SPOKEN_WORDS {
        return Vec::new();
    }
    let said: Vec<char> = words.iter().map(|w| fold(w)).collect::<String>().chars().collect();
    let scored: Vec<(f64, usize)> = names
        .enumerate()
        .filter_map(|(i, name)| {
            readings(name)
                .into_iter()
                .filter_map(|(known, cost)| {
                    let d = distance(&said, &known);
                    let len = said.len().max(known.len());
                    (d <= allowed(said.len().min(known.len()))).then(|| d as f64 / len.max(1) as f64 + cost)
                })
                .min_by(f64::total_cmp)
                .map(|score| (score, i))
        })
        .collect();
    let Some(best) = scored.iter().map(|s| s.0).min_by(f64::total_cmp) else { return Vec::new() };
    let mut near: Vec<(f64, usize)> = scored.into_iter().filter(|s| s.0 - best < TIE).collect();
    near.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
    near.into_iter().map(|s| s.1).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const APPS: &[&str] = &["Calculator", "Discord", "Firefox", "Google Chrome", "OBS Studio", "Spotify", "Steam", "Telegram", "Visual Studio Code", "WhatsApp", "Word", "Zoom"];

    fn found(spoken: &str) -> Vec<&'static str> {
        closest(spoken, APPS.iter().copied()).into_iter().map(|i| APPS[i]).collect()
    }

    #[test]
    fn cyrillic_and_misheard_names_find_the_program() {
        for (said, app) in [
            ("спотифай", "Spotify"), ("spotifi", "Spotify"), ("спатифай", "Spotify"), ("телеграм", "Telegram"), ("телеграмм", "Telegram"),
            ("вс код", "Visual Studio Code"), ("vs code", "Visual Studio Code"), ("дискорд", "Discord"), ("хром", "Google Chrome"),
            ("стим", "Steam"), ("ватсап", "WhatsApp"), ("вотсап", "WhatsApp"), ("фаерфокс", "Firefox"), ("ворд", "Word"), ("зум", "Zoom"),
        ] {
            assert_eq!(found(said), [app], "{said}");
        }
    }

    #[test]
    fn unrelated_words_find_nothing() {
        for said in ["", "powershell", "главную страницу", "main page", "погода", "новый документ на столе пожалуйста сейчас"] {
            assert_eq!(found(said), Vec::<&str>::new(), "{said}");
        }
    }

    #[test]
    fn two_names_that_fit_alike_are_both_given() {
        let names = ["Google Chrome", "Chrome Remote Desktop", "Notepad"];
        assert_eq!(closest("хром", names.into_iter()), [0, 1]);
    }
}
