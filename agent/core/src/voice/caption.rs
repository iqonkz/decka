//! T53.6: the part of an answer that is being read aloud, for the island and the panel by the clock. The answer on
//! the screen is cut into its sentences, a long one into parts that fit two lines of the panel. The voice is given
//! whole sentences, as before; which part of a sentence sounds now comes from the length of its sound (neural voices)
//! or from the word the voice has reached (the voices of Windows). An answer that fits as a whole has no parts.

use std::sync::Mutex;
use std::time::{Duration, Instant};

/// What two lines of the panel hold, characters. A shorter answer stays as it is.
pub const FITS: usize = 64;

/// An answer cut for reading: every sentence with the parts it is shown as.
#[derive(Debug, Clone, PartialEq)]
pub struct Plan {
    sentences: Vec<Sentence>,
}

#[derive(Debug, Clone, PartialEq)]
struct Sentence {
    text: String,
    parts: Vec<String>,
}

impl Plan {
    /// `None`: the answer is short enough to be seen as a whole, or it holds a block of code.
    pub fn new(text: &str) -> Option<Plan> {
        if text.chars().count() <= FITS || text.contains("```") {
            return None;
        }
        let sentences: Vec<Sentence> = sentences(text).into_iter().map(|s| Sentence { parts: parts(&s, FITS), text: s }).collect();
        (!sentences.is_empty()).then_some(Plan { sentences })
    }

    /// The sentences as the voice is to be given them, in order.
    pub fn sentences(&self) -> impl Iterator<Item = &str> {
        self.sentences.iter().map(|s| s.text.as_str())
    }

    /// When every part of sentence `n` begins, for a sound of `length`: by its share of the characters.
    fn schedule(&self, n: usize, from: Instant, length: Duration) -> Vec<(Instant, String)> {
        let Some(sentence) = self.sentences.get(n) else { return Vec::new() };
        let total: usize = sentence.parts.iter().map(|p| p.chars().count()).sum::<usize>().max(1);
        let mut before = 0;
        sentence
            .parts
            .iter()
            .map(|part| {
                let at = from + length.mul_f64(before as f64 / total as f64);
                before += part.chars().count();
                (at, part.clone())
            })
            .collect()
    }

    /// The part of sentence `n` the voice is in when it has gone `share` (0..1) of the way through it.
    fn part_at(&self, n: usize, share: f64) -> Option<&str> {
        let sentence = self.sentences.get(n)?;
        let total: usize = sentence.parts.iter().map(|p| p.chars().count()).sum();
        let mut upto = 0;
        let found = sentence.parts.iter().find(|part| {
            upto += part.chars().count();
            share * (total as f64) < upto as f64
        });
        found.or_else(|| sentence.parts.last()).map(String::as_str)
    }
}

/// A sign ends a sentence when a space or the end follows ("3.5" is one word); a line break always does.
fn sentences(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let (mut out, mut now) = (Vec::new(), String::new());
    for (i, c) in chars.iter().enumerate() {
        now.push(*c);
        let sign = matches!(c, '.' | '!' | '?' | '…') && chars.get(i + 1).is_none_or(|n| n.is_whitespace());
        if sign || matches!(c, '\n' | '。' | '！' | '？') {
            out.push(std::mem::take(&mut now));
        }
    }
    out.push(now);
    out.iter().map(|s| s.trim()).filter(|s| s.chars().any(char::is_alphanumeric)).map(str::to_string).collect()
}

/// A sentence as pieces of at most `max` characters: cut after a comma or a like sign in the second half of the piece,
/// otherwise at a space; a text without spaces (Japanese, Chinese) is cut where it is full.
fn parts(sentence: &str, max: usize) -> Vec<String> {
    let mut rest: Vec<char> = sentence.chars().collect();
    let mut out = Vec::new();
    while rest.len() > max {
        let pause = (max / 2..max).rev().find(|&i| matches!(rest[i], ',' | ';' | ':' | '—' | '、' | '，') && rest.get(i + 1).is_some_and(|c| c.is_whitespace() || !c.is_ascii()));
        let space = (1..=max).rev().find(|&i| rest[i].is_whitespace());
        let cut = pause.map(|i| i + 1).or(space).unwrap_or(max);
        out.push(rest[..cut].iter().collect::<String>().trim().to_string());
        rest.drain(..cut);
        let skip = rest.iter().take_while(|c| c.is_whitespace()).count();
        rest.drain(..skip);
    }
    if !rest.is_empty() {
        out.push(rest.into_iter().collect());
    }
    out
}

/// The parts that are to be shown, each from its moment.
#[derive(Default)]
struct Shown(Vec<(Instant, String)>);

impl Shown {
    fn sounding(&mut self, plan: &Plan, n: usize, length: Option<Duration>) {
        let mut steps = plan.schedule(n, Instant::now(), length.unwrap_or_default());
        if length.is_none() {
            steps.truncate(1);
        }
        if !steps.is_empty() {
            self.0 = steps;
        }
    }

    fn reached(&mut self, plan: &Plan, n: usize, share: f64) {
        if let Some(part) = plan.part_at(n, share) {
            self.0 = vec![(Instant::now(), part.to_string())];
        }
    }

    fn current(&self) -> Option<String> {
        let now = Instant::now();
        self.0.iter().rev().find(|(at, _)| *at <= now).map(|(_, part)| part.clone())
    }
}

static NOW: Mutex<Shown> = Mutex::new(Shown(Vec::new()));

fn shown() -> std::sync::MutexGuard<'static, Shown> {
    NOW.lock().unwrap_or_else(|e| e.into_inner())
}

/// Sentence `n` of the plan begins to sound and will take `length`; without a length its first part stays.
pub fn sounding(plan: &Plan, n: usize, length: Option<Duration>) {
    shown().sounding(plan, n, length);
}

/// The voice has reached `share` (0..1) of sentence `n`.
pub fn reached(plan: &Plan, n: usize, share: f64) {
    shown().reached(plan, n, share);
}

/// The reading is over or was stopped: the beginning of the answer is shown again.
pub fn clear() {
    shown().0.clear();
}

/// The part that sounds now; `None` while nothing with parts is read.
pub fn current() -> Option<String> {
    shown().current()
}
#[cfg(test)]
mod tests {
    use super::*;

    const LONG: &str = "Время полета до Луны зависит от типа миссии. Прямой полет занимает около трех дней. Станции летят дольше и тратят меньше топлива. Самый быстрый аппарат прошел мимо за девять часов.";

    /// Four sentences are shown one by one as they sound; "stop" brings the beginning back.
    #[test]
    fn a_long_answer_is_shown_part_by_part_as_it_sounds() {
        let plan = Plan::new(LONG).expect("long");
        let all: Vec<&str> = plan.sentences().collect();
        assert_eq!(all.len(), 4);
        let mut shown = Shown::default();
        assert_eq!(shown.current(), None, "nothing sounds yet");
        for (n, sentence) in all.iter().enumerate() {
            shown.sounding(&plan, n, Some(Duration::from_secs(60)));
            assert_eq!(shown.current().as_deref(), Some(*sentence), "sentence {n}");
        }
        shown.0.clear();
        assert_eq!(shown.current(), None, "stopped: the panel shows the answer itself");

        // A long sentence goes on to its next part as its sound goes on.
        let long = Plan::new("Прямой полет занимает около трех дней, а станции, которые экономят топливо, летят несколько недель или даже месяцев.").expect("long");
        shown.sounding(&long, 0, Some(Duration::from_millis(200)));
        let first = shown.current().expect("the first part");
        std::thread::sleep(Duration::from_millis(220));
        let last = shown.current().expect("the last part");
        assert!(first.starts_with("Прямой") && last.ends_with("месяцев.") && first != last, "{first} | {last}");
        shown.reached(&long, 0, 0.0);
        assert_eq!(shown.current().as_deref(), Some(first.as_str()), "by the word the voice is at");
        shown.reached(&long, 0, 0.99);
        assert_eq!(shown.current().as_deref(), Some(last.as_str()));
    }

    #[test]
    fn a_short_answer_and_code_have_no_parts() {
        assert_eq!(Plan::new("Сейчас 12:30."), None);
        assert_eq!(Plan::new(&"а".repeat(FITS)), None);
        assert_eq!(Plan::new(&format!("{LONG}\n```\ncode\n```")), None);
    }

    #[test]
    fn parts_fit_and_lose_nothing() {
        let sentence = "Прямой полет занимает около трех дней, а станции, которые экономят топливо, летят несколько недель или даже месяцев, как это делали некоторые аппараты.";
        let cut = parts(sentence, FITS);
        assert!(cut.len() > 1 && cut.iter().all(|p| p.chars().count() <= FITS), "{cut:?}");
        assert_eq!(cut.join(" "), sentence);
        assert!(cut[0].ends_with(','), "cut at a pause when there is one: {cut:?}");
        assert_eq!(parts(&"字".repeat(FITS + 10), FITS).iter().map(|p| p.chars().count()).collect::<Vec<_>>(), [FITS, 10]);
        assert_eq!(sentences("Это 3.5 дня. Да!\nНет"), ["Это 3.5 дня.", "Да!", "Нет"]);
    }
}
