//! T54.5 (DATA_MODEL.md 13.1 "Без ИИ"): the `clean` pass of a dictation without the model, by rules of the language
//! (`shared/voice/<lang>.json` → `dictation`): fillers out, a word said twice in a row once, a self-correction
//! ("A, no, B" → "B") when its marker stands between commas, spoken punctuation as signs and lines, a capital at the
//! start and a full stop at the end. Nothing is added by meaning: the words of the result are words of the input.

use serde::Deserialize;

/// The rules of one language.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rules {
    /// Words of hesitation ("э-э", "um"), left out wherever they stand.
    #[serde(default)]
    pub fillers: Vec<String>,
    /// Markers of a self-correction ("нет", "то есть", "I mean"), counted only between commas or dashes.
    #[serde(default)]
    pub corrections: Vec<String>,
    /// Spoken punctuation: the words and what they become (".", ",", "\n", "\n- " ...).
    #[serde(default)]
    pub punct_words: std::collections::BTreeMap<String, String>,
    /// Writing without spaces between words (ja, zh): fillers and spoken signs are found inside the text.
    #[serde(default)]
    pub no_spaces: bool,
    /// The sign put at the end when there is none ("." / "。" / "।").
    #[serde(default = "full_stop")]
    pub stop: String,
}

fn full_stop() -> String {
    ".".into()
}

#[derive(Deserialize)]
struct Table {
    #[serde(default)]
    dictation: Rules,
}

/// The rules of a language from its phrase table; empty rules for a table without them.
pub fn rules(lang: &str) -> Rules {
    serde_json::from_str::<Table>(super::host::table_text(lang)).map(|t| t.dictation).unwrap_or_default()
}

/// One piece of the text: a word (with the case it was said in) or a sign that stands for itself.
#[derive(Debug, Clone, PartialEq)]
enum Piece {
    Word(String),
    Sign(String),
}

fn key(word: &str) -> String {
    word.to_lowercase().replace('ё', "е")
}

/// A letter, a digit or a mark that belongs to the letter before it (the vowel signs of Devanagari, Arabic vowels).
fn word_char(c: char) -> bool {
    c.is_alphanumeric() || matches!(c as u32, 0x0300..=0x036F | 0x0610..=0x061A | 0x064B..=0x065F | 0x0670 | 0x0900..=0x0903 | 0x093A..=0x094F | 0x0951..=0x0957 | 0x0962..=0x0963)
}

fn pieces(text: &str) -> Vec<Piece> {
    let mut out = Vec::new();
    let mut word = String::new();
    for c in text.chars() {
        // A hyphen or an apostrophe inside a word belongs to it ("э-э", "don't").
        if word_char(c) || ((c == '-' || c == '\'' || c == '’') && !word.is_empty()) {
            word.push(c);
            continue;
        }
        if !word.is_empty() {
            out.push(Piece::Word(std::mem::take(&mut word)));
        }
        if !c.is_whitespace() {
            out.push(Piece::Sign(c.to_string()));
        }
    }
    if !word.is_empty() {
        out.push(Piece::Word(word));
    }
    out
}

/// The words of a phrase of the rules, as keys.
fn phrase(text: &str) -> Vec<String> {
    pieces(text).into_iter().filter_map(|p| if let Piece::Word(w) = p { Some(key(&w)) } else { None }).collect()
}

/// The words of `p` from `at` are `words` (signs between them break the match).
fn starts_with(p: &[Piece], at: usize, words: &[String]) -> bool {
    !words.is_empty() && words.iter().enumerate().all(|(i, w)| matches!(p.get(at + i), Some(Piece::Word(x)) if key(x) == *w))
}

fn is_comma(p: Option<&Piece>) -> bool {
    matches!(p, Some(Piece::Sign(s)) if [",", "،", "、", "，", "—", "–", "-"].contains(&s.as_str()))
}

/// Ends of a sentence after which a capital follows, in every script.
const ENDS: [&str; 9] = [".", "!", "?", "…", "。", "？", "！", "؟", "।"];

/// Longest first, so "то есть" wins over a shorter one that starts it.
fn by_length(list: &[String]) -> Vec<Vec<String>> {
    let mut out: Vec<Vec<String>> = list.iter().map(|s| phrase(s)).filter(|w| !w.is_empty()).collect();
    out.sort_by_key(|w| std::cmp::Reverse(w.len()));
    out
}

fn drop_fillers(p: Vec<Piece>, fillers: &[Vec<String>]) -> Vec<Piece> {
    let mut out: Vec<Piece> = Vec::with_capacity(p.len());
    let mut i = 0;
    while i < p.len() {
        if let Some(f) = fillers.iter().find(|f| starts_with(&p, i, f)) {
            i += f.len();
            // A comma that only held the filler apart goes with it: "ну, давай" → "давай".
            if is_comma(p.get(i)) && (out.is_empty() || is_comma(out.last())) {
                i += 1;
            }
            continue;
        }
        out.push(p[i].clone());
        i += 1;
    }
    // ", ," left behind becomes one comma; a comma at the very start goes.
    let mut clean: Vec<Piece> = Vec::with_capacity(out.len());
    for piece in out {
        if is_comma(Some(&piece)) && (clean.is_empty() || is_comma(clean.last())) {
            continue;
        }
        clean.push(piece);
    }
    clean
}

fn drop_repeats(p: Vec<Piece>) -> Vec<Piece> {
    let mut out: Vec<Piece> = Vec::with_capacity(p.len());
    for piece in p {
        if let (Piece::Word(w), Some(Piece::Word(last))) = (&piece, out.last()) {
            if key(w) == key(last) && w.chars().any(char::is_alphabetic) {
                continue;
            }
        }
        out.push(piece);
    }
    out
}

/// "A, marker, B" → "B" when A and B are one part of the phrase of at most 4 words each.
fn apply_corrections(mut p: Vec<Piece>, markers: &[Vec<String>]) -> Vec<Piece> {
    let mut i = 0;
    while i < p.len() {
        let Some(m) = markers.iter().find(|m| is_comma(i.checked_sub(1).and_then(|b| p.get(b))) && starts_with(&p, i, m)) else {
            i += 1;
            continue;
        };
        let after = i + m.len();
        let b_start = if is_comma(p.get(after)) { after + 1 } else { after };
        // B: the words up to the next sign; A: the words before the comma, back to the previous sign.
        let b_len = p[b_start..].iter().take_while(|x| matches!(x, Piece::Word(_))).count();
        let comma = i - 1;
        let a_avail = p[..comma].iter().rev().take_while(|x| matches!(x, Piece::Word(_))).count();
        if b_len == 0 || a_avail == 0 || b_len > 4 {
            i += 1;
            continue;
        }
        // A begins where B's first word was said before ("в четверг, нет, в пятницу"), else it is as long as B.
        let first = match &p[b_start] {
            Piece::Word(w) => key(w),
            Piece::Sign(_) => unreachable!(),
        };
        let window = a_avail.min(4);
        let same = (1..=window).find(|back| matches!(&p[comma - back], Piece::Word(w) if key(w) == first && *back <= window));
        let a_len = same.map_or(b_len.min(window), |back| back);
        if a_len > 4 {
            i += 1;
            continue;
        }
        p.drain(comma - a_len..b_start);
        i = comma - a_len;
    }
    p
}

fn apply_punct(p: Vec<Piece>, punct: &[(Vec<String>, String)]) -> Vec<Piece> {
    let mut out: Vec<Piece> = Vec::with_capacity(p.len());
    let mut i = 0;
    while i < p.len() {
        if let Some((words, sign)) = punct.iter().find(|(w, _)| starts_with(&p, i, w)) {
            // A sign the recognition already put next to the spoken one is replaced, not doubled; a new line keeps the
            // sign before it ("молоко точка новая строка").
            while !sign.starts_with('\n') && matches!(out.last(), Some(Piece::Sign(s)) if !s.starts_with('\n')) {
                out.pop();
            }
            out.push(Piece::Sign(sign.clone()));
            i += words.len();
            while matches!(p.get(i), Some(Piece::Sign(s)) if [".", ",", "!", "?", ";", ":", "،", "、", "，", "。", "？", "！", "؟", "।"].contains(&s.as_str())) {
                i += 1;
            }
            continue;
        }
        out.push(p[i].clone());
        i += 1;
    }
    out
}

fn capital(word: &str) -> String {
    let mut c = word.chars();
    c.next().map(|f| f.to_uppercase().chain(c).collect()).unwrap_or_default()
}

fn render(p: &[Piece], rules: &Rules) -> String {
    let mut out = String::new();
    let mut upper = true;
    for piece in p {
        match piece {
            Piece::Word(w) => {
                if !rules.no_spaces && !out.is_empty() && !out.ends_with('\n') && !out.ends_with("- ") && !out.ends_with(['(', '«', '"']) {
                    out.push(' ');
                }
                if upper {
                    out.push_str(&capital(w));
                } else {
                    out.push_str(w);
                }
                upper = false;
            }
            Piece::Sign(s) if s.starts_with('\n') => {
                out = out.trim_end().to_string();
                out.push_str(s);
                upper = true;
            }
            Piece::Sign(s) => {
                if ["(", "«"].contains(&s.as_str()) && !out.is_empty() && !out.ends_with('\n') {
                    out.push(' ');
                }
                out.push_str(s);
                if ENDS.contains(&s.as_str()) {
                    upper = true;
                }
            }
        }
    }
    let mut out = out.trim().to_string();
    let ended = |s: &str| ENDS.iter().chain([":", ";", "：", "；"].iter()).any(|e| s.ends_with(e));
    if !out.is_empty() && !ended(&out) {
        out = out.trim_end_matches([',', '،', '、', '，', '-', '—']).trim_end().to_string();
        if !out.is_empty() {
            out.push_str(&rules.stop);
        }
    }
    out
}

/// ja, zh: fillers go and spoken signs become signs wherever they are in the text (there are no spaces to find words).
fn inside_text(raw: &str, rules: &Rules) -> String {
    let mut text = raw.to_string();
    let mut fillers: Vec<&String> = rules.fillers.iter().collect();
    fillers.sort_by_key(|f| std::cmp::Reverse(f.chars().count()));
    for f in fillers {
        text = text.replace(f.as_str(), " ");
    }
    let mut punct: Vec<(&String, &String)> = rules.punct_words.iter().collect();
    punct.sort_by_key(|(w, _)| std::cmp::Reverse(w.chars().count()));
    for (word, sign) in punct {
        text = text.replace(word.as_str(), &format!(" {sign} "));
    }
    text
}

/// The `clean` pass by rules. Takes well under the 20 ms of DATA_MODEL.md 13.1 for a dictation of any length.
pub fn clean(raw: &str, rules: &Rules) -> String {
    let fillers = by_length(&rules.fillers);
    let markers = by_length(&rules.corrections);
    let mut punct: Vec<(Vec<String>, String)> = rules.punct_words.iter().map(|(w, s)| (phrase(w), s.clone())).filter(|(w, _)| !w.is_empty()).collect();
    punct.sort_by_key(|(w, _)| std::cmp::Reverse(w.len()));
    let text = if rules.no_spaces { inside_text(raw, rules) } else { raw.to_string() };
    let p = pieces(&text);
    let p = drop_fillers(p, &fillers);
    let p = drop_repeats(p);
    let p = apply_corrections(p, &markers);
    let p = apply_punct(p, &punct);
    // A spoken sign that stood alone after the text of ja/zh was cut: what is left of the comma before it goes too.
    let p: Vec<Piece> = p.into_iter().fold(Vec::new(), |mut acc, piece| {
        if matches!(&piece, Piece::Sign(s) if s.starts_with('\n')) {
            while is_comma(acc.last()) {
                acc.pop();
            }
        }
        acc.push(piece);
        acc
    });
    render(&p, rules)
}

#[cfg(test)]
mod tests {
    use super::*;

    const LANGS: [&str; 11] = ["en", "zh", "hi", "es", "ar", "fr", "pt", "ru", "de", "ja", "kk"];

    /// Letters and digits only: what the guard compares.
    fn letters(s: &str) -> usize {
        s.chars().filter(|c| c.is_alphanumeric()).count()
    }

    fn check(lang: &str, pairs: &[(&str, &str)]) {
        let r = rules(lang);
        for (said, want) in pairs {
            let got = clean(said, &r);
            assert_eq!(got, *want, "[{lang}] {said:?}");
            assert!(letters(&got) <= letters(said), "[{lang}] longer than said: {said:?} -> {got:?}");
        }
    }

    #[test]
    fn every_language_has_its_rules() {
        for lang in LANGS {
            let r = rules(lang);
            assert!(r.fillers.len() >= 10, "{lang}: {} fillers", r.fillers.len());
            assert!(!r.corrections.is_empty() && !r.punct_words.is_empty(), "{lang}");
            assert!(r.punct_words.values().all(|s| !s.is_empty() && !s.chars().any(char::is_alphanumeric)), "{lang}: a spoken sign is a sign");
        }
    }

    #[test]
    fn russian() {
        check(
            "ru",
            &[
                ("э-э ну давай встретимся завтра", "Давай встретимся завтра."),
                ("встретимся в четверг, нет, в пятницу", "Встретимся в пятницу."),
                ("я я думаю что это хорошо", "Я думаю что это хорошо."),
                ("привет запятая как дела вопросительный знак", "Привет, как дела?"),
                ("купить молоко точка новая строка позвонить маме", "Купить молоко.\nПозвонить маме."),
                ("у меня нет времени", "У меня нет времени."),
                ("список двоеточие пункт хлеб пункт сыр", "Список:\n- Хлеб\n- Сыр."),
                ("ну это как бы самое главное", "Это самое главное."),
                ("отправь в 5 часов, то есть, в 6 часов", "Отправь в 6 часов."),
            ],
        );
    }

    #[test]
    fn english() {
        check(
            "en",
            &[
                ("um I think we should go", "I think we should go."),
                ("let's meet on Tuesday, I mean, on Wednesday", "Let's meet on Wednesday."),
                ("the the report is ready", "The report is ready."),
                ("hello comma how are you question mark", "Hello, how are you?"),
                ("buy milk period new line call mom", "Buy milk.\nCall mom."),
                ("uh you know it works", "It works."),
                ("I have no time", "I have no time."),
                ("send it at 5, no wait, at 6", "Send it at 6."),
            ],
        );
    }

    #[test]
    fn the_other_languages() {
        check("kk", &[("ммм ертең кездесейік", "Ертең кездесейік."), ("сейсенбіде, жоқ, сәрсенбіде", "Сәрсенбіде."), ("сәлем үтір қалайсың сұрақ белгісі", "Сәлем, қалайсың?")]);
        check("de", &[("äh wir treffen uns morgen", "Wir treffen uns morgen."), ("am Dienstag, ich meine, am Mittwoch", "Am Mittwoch."), ("hallo Komma wie geht's Fragezeichen", "Hallo, wie geht's?")]);
        check("fr", &[("euh on se voit demain", "On se voit demain."), ("mardi, enfin, mercredi", "Mercredi."), ("bonjour virgule ça va point d'interrogation", "Bonjour, ça va?")]);
        check("es", &[("eh nos vemos mañana", "Nos vemos mañana."), ("el martes, digo, el miércoles", "El miércoles."), ("hola coma qué tal signo de interrogación", "Hola, qué tal?")]);
        check("pt", &[("hã a gente se vê amanhã", "A gente se vê amanhã."), ("na terça, quer dizer, na quarta", "Na quarta."), ("olá vírgula tudo bem ponto de interrogação", "Olá, tudo bem?")]);
        check("ar", &[("اممم نلتقي غدا", "نلتقي غدا."), ("يوم الثلاثاء، أقصد، يوم الأربعاء", "يوم الأربعاء."), ("مرحبا فاصلة كيف حالك علامة استفهام", "مرحبا، كيف حالك؟")]);
        check("hi", &[("अं हम कल मिलते हैं", "हम कल मिलते हैं।"), ("मंगलवार को, मतलब, बुधवार को", "बुधवार को।"), ("नमस्ते अल्पविराम कैसे हो प्रश्नचिह्न", "नमस्ते, कैसे हो?")]);
        check("ja", &[("えーと明日会おう", "明日会おう。"), ("火曜日、じゃなくて、水曜日", "水曜日。"), ("こんにちは読点元気疑問符", "こんにちは、元気？")]);
        check("zh", &[("嗯明天见", "明天见。"), ("星期二，不对，星期三", "星期三。"), ("你好逗号你好吗问号", "你好，你好吗？")]);
    }

    #[test]
    fn a_long_dictation_is_cleaned_within_20_ms() {
        let r = rules("ru");
        let long = "ну э-э давай встретимся в четверг, нет, в пятницу запятая и обсудим отчёт точка ".repeat(40);
        // The best of five: the other tests run beside this one and slow the debug build down.
        let fastest = (0..5)
            .map(|_| {
                let began = std::time::Instant::now();
                let out = clean(&long, &r);
                assert!(letters(&out) <= letters(&long));
                began.elapsed()
            })
            .min()
            .unwrap();
        assert!(fastest < std::time::Duration::from_millis(20), "{fastest:?}");
    }
}
