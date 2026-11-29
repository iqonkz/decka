//! T33.1: the pure parts of the Piper voices (VITS models, ONNX) that `sherpa-onnx` reads aloud. The phonemes come from
//! the separate program espeak-ng (GPL-3.0, downloaded on demand, never linked); here the text is cut into sentences and
//! clauses, the output of espeak-ng is put together the way `piper-phonemize` does it, and the files of a voice are made
//! fit for sherpa-onnx.

use std::collections::BTreeMap;

use serde_json::Value;

/// What the configuration of a voice (`<voice>.onnx.json`) says.
#[derive(Debug, Clone, PartialEq)]
pub struct VoiceConfig {
    pub sample_rate: u32,
    /// The voice of espeak-ng that gives the phonemes of this model.
    pub espeak_voice: String,
    pub language: String,
    pub noise_scale: f32,
    pub noise_w: f32,
    pub length_scale: f32,
    pub speakers: u32,
    /// Symbol -> id. A symbol of several characters is a vowel cluster of the newer voices ("aɪ").
    pub symbols: BTreeMap<String, i64>,
}

pub fn parse_config(json: &str) -> Result<VoiceConfig, String> {
    let v: Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let text = |p: &str| v.pointer(p).and_then(Value::as_str).map(str::to_string);
    let number = |p: &str, or: f64| v.pointer(p).and_then(Value::as_f64).unwrap_or(or) as f32;
    if text("/phoneme_type").is_some_and(|t| t != "espeak") {
        return Err("this voice needs another phonemizer".into());
    }
    let mut symbols = BTreeMap::new();
    for (symbol, ids) in v.pointer("/phoneme_id_map").and_then(Value::as_object).ok_or("no phoneme_id_map")? {
        let id = ids.get(0).and_then(Value::as_i64).ok_or("a symbol without an id")?;
        symbols.insert(symbol.clone(), id);
    }
    let espeak_voice = text("/espeak/voice").filter(|v| !v.is_empty() && v.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')).ok_or("no espeak voice")?;
    Ok(VoiceConfig {
        sample_rate: v.pointer("/audio/sample_rate").and_then(Value::as_u64).ok_or("no sample rate")? as u32,
        espeak_voice,
        language: text("/language/name_english").unwrap_or_default(),
        noise_scale: number("/inference/noise_scale", 0.667),
        noise_w: number("/inference/noise_w", 0.8),
        length_scale: number("/inference/length_scale", 1.0),
        speakers: v.pointer("/num_speakers").and_then(Value::as_u64).unwrap_or(1) as u32,
        symbols,
    })
}

/// sherpa-onnx takes one code point per symbol: a cluster of several characters gets a code point of the private area.
const CLUSTER_BASE: u32 = 0xE000;

impl VoiceConfig {
    /// The clusters of the voice, in a fixed order, with the code point that stands for each.
    pub fn clusters(&self) -> Vec<(Vec<char>, char)> {
        let mut many: Vec<(&String, &i64)> = self.symbols.iter().filter(|(s, _)| s.chars().count() > 1).collect();
        many.sort_by_key(|(_, id)| **id);
        many.into_iter().enumerate().filter_map(|(i, (s, _))| Some((s.chars().collect(), char::from_u32(CLUSTER_BASE + i as u32)?))).collect()
    }

    /// `tokens.txt` of sherpa-onnx: a symbol and its id on each line, in the order of the ids.
    pub fn tokens(&self) -> String {
        let clusters = self.clusters();
        let mut lines: Vec<(i64, String)> = self
            .symbols
            .iter()
            .filter_map(|(symbol, id)| {
                let chars: Vec<char> = symbol.chars().collect();
                let one = match chars.as_slice() {
                    [one] => *one,
                    _ => clusters.iter().find(|(c, _)| *c == chars)?.1,
                };
                Some((*id, format!("{one} {id}\n")))
            })
            .collect();
        lines.sort();
        lines.into_iter().map(|l| l.1).collect()
    }

    /// The code points of a sentence for sherpa-onnx: clusters put together, symbols the voice does not know left out.
    pub fn encode(&self, phonemes: &[char]) -> Vec<i32> {
        let clusters = self.clusters();
        let mut out = Vec::new();
        let mut i = 0;
        while i < phonemes.len() {
            if let Some((c, one)) = clusters.iter().find(|(c, _)| phonemes[i..].starts_with(c)) {
                out.push(*one as i32);
                i += c.len();
                continue;
            }
            if self.symbols.contains_key(phonemes[i].to_string().as_str()) {
                out.push(phonemes[i] as i32);
            }
            i += 1;
        }
        out
    }

    /// The metadata sherpa-onnx reads from the model, as protobuf bytes: appended to the `.onnx` file they add entries of
    /// the repeated field `metadata_props` (14) of the model.
    pub fn onnx_metadata(&self) -> Vec<u8> {
        let rate = self.sample_rate.to_string();
        let speakers = self.speakers.to_string();
        let pairs = [("model_type", "vits"), ("comment", "piper"), ("language", &self.language), ("voice", &self.espeak_voice), ("has_espeak", "1"), ("n_speakers", &speakers), ("sample_rate", &rate)];
        let mut out = Vec::new();
        for (key, value) in pairs {
            let mut entry = Vec::new();
            field(&mut entry, 1, key.as_bytes());
            field(&mut entry, 2, value.as_bytes());
            field(&mut out, 14, &entry);
        }
        out
    }
}

/// A length-delimited protobuf field.
fn field(out: &mut Vec<u8>, number: u32, bytes: &[u8]) {
    for mut v in [u64::from(number << 3 | 2), bytes.len() as u64] {
        while v >= 0x80 {
            out.push((v as u8 & 0x7f) | 0x80);
            v >>= 7;
        }
        out.push(v as u8);
    }
    out.extend_from_slice(bytes);
}

/// The longest clause given to espeak-ng at once, characters.
const MAX_CLAUSE: usize = 400;

/// A part of a sentence with the sign that ends it.
#[derive(Debug, Clone, PartialEq)]
pub struct Clause {
    pub text: String,
    pub end: char,
}

/// Sentences, each as its clauses. A sign counts only before a space, a closing sign or the end ("3.5" is one word). A
/// line break ends a sentence.
pub fn sentences(text: &str) -> Vec<Vec<Clause>> {
    let (mut out, mut sentence, mut clause) = (Vec::new(), Vec::<Clause>::new(), String::new());
    let chars: Vec<char> = text.chars().collect();
    let close = |sentence: &mut Vec<Clause>, clause: &mut String, end: char| {
        let t = clause.trim().to_string();
        clause.clear();
        if t.chars().any(char::is_alphanumeric) {
            sentence.push(Clause { text: t, end });
        } else if matches!(end, '.' | '?' | '!') {
            // "?!" and "...": the sentence keeps the stronger sign.
            if let Some(last) = sentence.last_mut() {
                if last.end == '.' {
                    last.end = end;
                }
            }
        }
    };
    for (i, c) in chars.iter().enumerate() {
        let sign = match c {
            '.' | '…' => Some('.'),
            '?' | '？' | '؟' => Some('?'),
            '!' | '！' => Some('!'),
            ',' | '،' => Some(','),
            ':' => Some(':'),
            ';' | '؛' => Some(';'),
            '。' => Some('.'),
            '\n' => Some('.'),
            _ => None,
        };
        let boundary = chars.get(i + 1).is_none_or(|n| !n.is_alphanumeric()) || matches!(c, '。' | '？' | '！' | '\n');
        match sign.filter(|_| boundary) {
            Some(end) => {
                close(&mut sentence, &mut clause, end);
                if matches!(end, '.' | '?' | '!') && !sentence.is_empty() {
                    out.push(std::mem::take(&mut sentence));
                }
            }
            None => {
                clause.push(*c);
                // Cut at a space, with room for the word that is being finished.
                if clause.chars().count() >= MAX_CLAUSE - 60 && c.is_whitespace() {
                    close(&mut sentence, &mut clause, ',');
                }
            }
        }
    }
    close(&mut sentence, &mut clause, '.');
    if let Some(last) = sentence.last_mut() {
        // The text ended without a sign.
        if !matches!(last.end, '.' | '?' | '!') {
            last.end = '.';
        }
    }
    if !sentence.is_empty() {
        out.push(sentence);
    }
    out
}

/// A precomposed letter of the output of espeak-ng as the letter and its mark (the maps of the voices hold them apart).
fn apart(c: char) -> Option<(char, char)> {
    const TABLE: &[(char, char, char)] = &[
        ('ç', 'c', '\u{327}'),
        ('ã', 'a', '\u{303}'),
        ('õ', 'o', '\u{303}'),
        ('ẽ', 'e', '\u{303}'),
        ('ĩ', 'i', '\u{303}'),
        ('ũ', 'u', '\u{303}'),
        ('ñ', 'n', '\u{303}'),
        ('á', 'a', '\u{301}'),
        ('é', 'e', '\u{301}'),
        ('í', 'i', '\u{301}'),
        ('ó', 'o', '\u{301}'),
        ('ú', 'u', '\u{301}'),
        ('à', 'a', '\u{300}'),
        ('è', 'e', '\u{300}'),
        ('ä', 'a', '\u{308}'),
        ('ë', 'e', '\u{308}'),
        ('ï', 'i', '\u{308}'),
        ('ö', 'o', '\u{308}'),
        ('ü', 'u', '\u{308}'),
        ('ÿ', 'y', '\u{308}'),
        ('â', 'a', '\u{302}'),
        ('ê', 'e', '\u{302}'),
        ('î', 'i', '\u{302}'),
        ('ô', 'o', '\u{302}'),
        ('û', 'u', '\u{302}'),
    ];
    TABLE.iter().find(|t| t.0 == c).map(|t| (t.1, t.2))
}

/// The phonemes of a sentence from the IPA that espeak-ng wrote for each of its clauses (`ipa[i]` for `clauses[i]`):
/// the lines joined by a space, the flags of a change of language `(en)` left out, the sign of the clause behind it.
pub fn assemble(clauses: &[Clause], ipa: &[String]) -> Vec<char> {
    let mut out = Vec::new();
    for (clause, said) in clauses.iter().zip(ipa) {
        let mut words = String::new();
        let mut flag = false;
        for c in said.chars() {
            match c {
                '(' => flag = true,
                ')' => flag = false,
                '\u{200d}' | '_' => {}
                c if !flag => words.push(if c.is_whitespace() { ' ' } else { c }),
                _ => {}
            }
        }
        let words = words.split_whitespace().collect::<Vec<_>>().join(" ");
        if words.is_empty() {
            continue;
        }
        for c in words.chars() {
            match apart(c) {
                Some((letter, mark)) => out.extend([letter, mark]),
                None => out.push(c),
            }
        }
        out.push(clause.end);
        if matches!(clause.end, ',' | ':' | ';') {
            out.push(' ');
        }
    }
    // A clause sign at the very end of a sentence takes no space behind it.
    while out.last() == Some(&' ') {
        out.pop();
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn config() -> VoiceConfig {
        parse_config(
            &json!({ "audio": { "sample_rate": 22050 }, "espeak": { "voice": "de" }, "language": { "name_english": "German" }, "inference": { "noise_scale": 0.5, "noise_w": 0.333 }, "num_speakers": 1,
                "phoneme_id_map": { "_": [0], "^": [1], "$": [2], " ": [3], "a": [4], "ɪ": [5], ".": [6], "aɪ": [161], "eɪ": [164] } })
            .to_string(),
        )
        .unwrap()
    }

    #[test]
    fn the_tables_of_a_voice_hold_one_code_point_per_symbol_and_clusters_get_their_own() {
        let c = config();
        assert_eq!((c.sample_rate, c.espeak_voice.as_str(), c.language.as_str()), (22050, "de", "German"));
        assert_eq!(c.tokens(), "_ 0\n^ 1\n$ 2\n  3\na 4\nɪ 5\n. 6\n\u{e000} 161\n\u{e001} 164\n");
        let said: Vec<char> = "aɪ a x.".chars().collect();
        assert_eq!(c.encode(&said), [0xE000, ' ' as i32, 'a' as i32, ' ' as i32, '.' as i32], "x is not a symbol of the voice");
        assert!(parse_config(r#"{"phoneme_type":"pinyin"}"#).is_err());
        assert!(parse_config(&json!({ "audio": { "sample_rate": 1 }, "espeak": { "voice": "../x" }, "phoneme_id_map": {} }).to_string()).is_err());
    }

    #[test]
    fn the_metadata_of_a_model_is_protobuf_field_14() {
        let bytes = config().onnx_metadata();
        // Field 14, length 18: key "model_type", value "vits".
        assert_eq!(&bytes[..20], b"\x72\x12\x0a\x0amodel_type\x12\x04vits");
        assert!(bytes.windows(5).any(|w| w == b"22050") && bytes.windows(5).any(|w| w == b"piper"));
    }

    #[test]
    fn a_text_becomes_sentences_of_clauses() {
        let got = sentences("Привет, как дела? Это 3.5 метра: да!\nГотово");
        let shape: Vec<Vec<(&str, char)>> = got.iter().map(|s| s.iter().map(|c| (c.text.as_str(), c.end)).collect()).collect();
        assert_eq!(shape, [vec![("Привет", ','), ("как дела", '?')], vec![("Это 3.5 метра", ':'), ("да", '!')], vec![("Готово", '.')]]);
        assert_eq!(sentences("Что?! ... Ну,").len(), 2);
        assert!(sentences(" ... \n ").is_empty());
        let long = "слово ".repeat(200);
        assert!(sentences(&long)[0].iter().all(|c| c.text.chars().count() <= MAX_CLAUSE));
    }

    /// T33.1: 20 phrases each of Russian and English against the phonemes of `piper-phonemize` 2023.11.14-4. The
    /// fixture holds what the official espeak-ng 1.52.0 wrote for each clause and what the reference gave. Four phrases
    /// differ in one vowel: the data of espeak-ng is newer than that of the reference (docs/BLOCKERS.md).
    #[test]
    fn the_phonemes_of_40_phrases_are_those_of_piper_phonemize() {
        let fixture: Value = serde_json::from_str(include_str!("../../tests/fixtures/piper_phonemes.json")).unwrap();
        for (lang, expected_other) in [("ru", 1), ("en", 3)] {
            let items = fixture[lang].as_array().unwrap();
            assert_eq!(items.len(), 20);
            let mut other = 0;
            for item in items {
                let text = item["text"].as_str().unwrap();
                let mut got = Vec::new();
                for (sentence, ipa) in sentences(text).iter().zip(item["espeak"].as_array().unwrap()) {
                    let ipa: Vec<String> = ipa.as_array().unwrap().iter().map(|s| s.as_str().unwrap().to_string()).collect();
                    assert_eq!(ipa.len(), sentence.len(), "{lang}: {text}");
                    got.extend(assemble(sentence, &ipa));
                }
                let wanted: Vec<char> = item["reference"].as_str().unwrap().chars().collect();
                if got != wanted {
                    other += 1;
                    let unlike = got.iter().zip(&wanted).filter(|(a, b)| a != b).count();
                    assert!(got.len() == wanted.len() && unlike <= 1, "{lang}: {text}: {got:?}");
                }
            }
            assert_eq!(other, expected_other, "{lang}");
        }
    }

    #[test]
    fn the_output_of_espeak_is_put_together_with_the_signs() {
        let clauses = sentences("Раз, два; три?").remove(0);
        let ipa = ["rˈas\n".to_string(), "(en)dvˈa(ru)".to_string(), "trʲˈi\n fˈo ".to_string()];
        assert_eq!(assemble(&clauses, &ipa).into_iter().collect::<String>(), "rˈas, dvˈa; trʲˈi fˈo?");
        let german = sentences("ich").remove(0);
        assert_eq!(assemble(&german, &["ɪç".to_string()]), ['ɪ', 'c', '\u{327}', '.']);
        // A clause that gave nothing leaves no sign behind.
        let two = sentences("a, b.").remove(0);
        assert_eq!(assemble(&two, &["a".to_string(), String::new()]).into_iter().collect::<String>(), "a,");
    }
}
