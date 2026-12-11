//! T54.2: commands understood without AI, by recognition model. The phrases of `shared/voice/eval/<lang>.json`, said by
//! Piper voices (`tools/stt-eval/commands.mjs` makes the WAV files and `list.json`), go through the agent's own
//! recognition path (`Supervisor::transcribe_prompted` with the prompt of the phrase table, whisper on the processor)
//! and then through `collapse_command` and the phrase table, as a phrase of the mode `commands` does. Prints one row per
//! language: the share of correct commands among the phrases the table understands as written (the share the rule of
//! T54.2 compares; the eval list also holds questions for the model, which no recognition can bring to the table), the
//! share of all phrases, the average time of recognition and the time the model took to load.
//!
//!   cargo run --release -p decka-core --example stt_commands -- --whisper <whisper-server.exe> --model <ggml .bin>
//!       --list <list.json> [--verbose]
//!   cargo run -p decka-core --example stt_commands -- --list <list.json> --text   (the table on the written phrase)

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use decka_core::ai::supervisor::{Supervisor, SupervisorConfig};
use decka_core::voice::host::table_text;
use decka_core::voice::matcher::{Match, Table};
use decka_core::voice::tools::{validate, RawCall, Resolved};
use serde_json::Value;

/// The same comparison as `voice_eval`: every expected argument is there; text without case and by containment.
fn args_match(expected: &Value, actual: &Value) -> bool {
    let Some(exp) = expected.as_object() else { return true };
    exp.iter().all(|(k, v)| match (v, actual.get(k)) {
        (Value::String(a), Some(Value::String(b))) => {
            let (a, b) = (a.to_lowercase(), b.to_lowercase());
            a == b || (!a.is_empty() && !b.is_empty() && (a.contains(&b) || b.contains(&a)))
        }
        (a, Some(b)) => a == b,
        _ => false,
    })
}

/// A PCM16 WAV of any rate as 16 kHz mono PCM16 bytes, what the recording of the agent hands to the recognition.
fn pcm16k(path: &std::path::Path) -> Vec<u8> {
    let buf = std::fs::read(path).expect("wav");
    let (mut at, mut rate, mut channels, mut data) = (12usize, 16_000u32, 1u16, &buf[0..0]);
    while at + 8 <= buf.len() {
        let size = u32::from_le_bytes(buf[at + 4..at + 8].try_into().unwrap()) as usize;
        let body = &buf[at + 8..(at + 8 + size).min(buf.len())];
        match &buf[at..at + 4] {
            b"fmt " => {
                channels = u16::from_le_bytes([body[2], body[3]]);
                rate = u32::from_le_bytes(body[4..8].try_into().unwrap());
            }
            b"data" => data = body,
            _ => {}
        }
        at += 8 + size + (size & 1);
    }
    let frames = data.len() / (2 * channels as usize);
    let mono: Vec<f64> = (0..frames)
        .map(|i| (0..channels as usize).map(|c| i16::from_le_bytes([data[(i * channels as usize + c) * 2], data[(i * channels as usize + c) * 2 + 1]]) as f64).sum::<f64>() / channels as f64)
        .collect();
    let n = frames * 16_000 / rate as usize;
    let mut out = Vec::with_capacity(n * 2);
    for i in 0..n {
        let x = i as f64 * rate as f64 / 16_000.0;
        let k = x as usize;
        let v = mono[k] + (mono[(k + 1).min(frames - 1)] - mono[k]) * (x - k as f64);
        out.extend_from_slice(&(v.round().clamp(-32768.0, 32767.0) as i16).to_le_bytes());
    }
    out
}

#[tokio::main]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let get = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let verbose = args.iter().any(|a| a == "--verbose");
    // `--text`: the table reads the written phrase instead of the recognised one: the ceiling of the table path, the
    // share any recognition can reach on this list (some phrases of the eval list are for the model, not the table).
    let text_only = args.iter().any(|a| a == "--text");
    let list: Vec<Value> = serde_json::from_str(&std::fs::read_to_string(get("--list").expect("--list <list.json>")).expect("list")).expect("list parses");
    if text_only {
        let rows = score(&list, verbose, None).await;
        println!("written text, no recognition");
        print_rows(rows);
        return;
    }
    let model = PathBuf::from(get("--model").expect("--model <ggml .bin>"));
    let sup = Supervisor::new(tokio::runtime::Handle::current()).expect("supervisor");
    sup.configure(Some(SupervisorConfig {
        llama_exe: PathBuf::from("none"),
        llama_model: PathBuf::from("none"),
        mmproj: None,
        ngl: 0,
        whisper_exe: PathBuf::from(get("--whisper").expect("--whisper <whisper-server.exe>")),
        whisper_model: model.clone(),
        unload_after_ms: 0,
        whisper_gpu: false,
        commands_only: true,
        no_card: true,
    }));
    let t = Instant::now();
    sup.ensure_stt().await.expect("the recognition starts");
    let load = t.elapsed();
    let rows = score(&list, verbose, Some(&sup)).await;
    let size = std::fs::metadata(&model).map_or(0, |m| m.len());
    println!("model {} ({:.0} MB), loaded in {:.2} s", model.file_name().unwrap().to_string_lossy(), size as f64 / 1e6, load.as_secs_f64());
    print_rows(rows);
}

/// Per language: phrases, phrases the table understands as written (the ceiling), correct ones, correct ones among the
/// ceiling, time of recognition.
#[derive(Default)]
struct Row {
    phrases: u32,
    ceiling: u32,
    correct: u32,
    correct_of_ceiling: u32,
    time: Duration,
}

type Rows = BTreeMap<String, Row>;

/// What the table makes of `text`, checked and normalised as the agent does; whether it is the expected command.
fn understood(table: &Table, ctx: &decka_core::voice::tools::Context, text: &str, item: &Value) -> (bool, Option<String>) {
    let got = match table.matches(text) {
        Match::Hit(i) => {
            let raw = RawCall { tool: i.tool, args: Value::Object(i.args) };
            (!matches!(validate(&raw, ctx), Resolved::Reject(_))).then_some(raw)
        }
        _ => None,
    };
    let got = got.map(|mut c| {
        if let Value::Object(m) = &c.args {
            c.args = Value::Object(decka_core::voice::tools::normalize(&c.tool, m, &decka_core::assistant::Local::now()));
        }
        c
    });
    let tool = item["tool"].as_str().unwrap_or_default();
    let ok = got.as_ref().is_some_and(|c| c.tool == tool && args_match(&item["args"], &c.args));
    (ok, got.map(|c| c.tool))
}

/// Every phrase of the list through the recognition (`sup`) or as written (`None`), then the table. The heard text goes
/// through `collapse_command` first, as in the agent (`host.rs`): whisper may say a short command two or more times.
async fn score(list: &[Value], verbose: bool, sup: Option<&Supervisor>) -> Rows {
    let mut tables: BTreeMap<String, (Table, String)> = BTreeMap::new();
    let mut rows = Rows::new();
    for item in list {
        let lang = item["lang"].as_str().unwrap_or("en").to_string();
        let (table, prompt) = tables.entry(lang.clone()).or_insert_with(|| {
            let table = Table::parse(table_text(&lang)).expect("the phrase table parses");
            let prompt = table.stt_prompt();
            (table, prompt)
        });
        let mut ctx = decka_core::voice::tools::Context { lang: lang.clone(), ..eval_context() };
        if lang == "ru" {
            ctx.ha = vec![("light.bedroom".into(), "Свет в спальне".into()), ("light.kitchen".into(), "Свет на кухне".into())];
        }
        let said = item["say"].as_str().unwrap_or_default();
        let (in_ceiling, _) = understood(table, &ctx, said, item);
        let t = Instant::now();
        let heard = match sup {
            Some(sup) => {
                let pcm = pcm16k(std::path::Path::new(item["wav"].as_str().expect("wav")));
                let prompt = (!std::env::args().any(|a| a == "--no-prompt")).then_some(prompt.as_str());
                let raw = sup.transcribe_prompted(&pcm, &lang, prompt).await.unwrap_or_default();
                decka_core::voice::transcript::collapse_command(&raw)
            }
            None => said.to_string(),
        };
        let took = t.elapsed();
        let (ok, got) = understood(table, &ctx, &heard, item);
        if show_all() {
            println!("[{lang}] {}{} | {said:?} -> {heard:?} | {}", if ok { "ok" } else { "MISS" }, if in_ceiling { "" } else { " (not a table phrase)" }, got.as_deref().unwrap_or("-"));
        } else if !ok && verbose {
            eprintln!("[{lang}] said {said:?} heard {heard:?}: expected {}, got {got:?}", item["tool"]);
        }
        let row = rows.entry(lang).or_default();
        row.phrases += 1;
        row.ceiling += u32::from(in_ceiling);
        row.correct += u32::from(ok);
        row.correct_of_ceiling += u32::from(ok && in_ceiling);
        row.time += took;
    }
    rows
}

/// `--all`: one line per phrase, "said -> heard", to read what the recognition made of it.
fn show_all() -> bool {
    std::env::args().any(|a| a == "--all")
}

/// "of the table" is the share the rule of T54.2 compares: among the phrases the table understands as written, the
/// ones it also understands as heard; "of all" counts the phrases meant for the model too.
fn print_rows(rows: Rows) {
    println!("| lang | phrases | table phrases | correct of the table | share of the table | share of all | recognition, ms |");
    println!("|---|---|---|---|---|---|---|");
    for (lang, r) in rows {
        let pct = |a: u32, b: u32| a as f64 * 100.0 / b.max(1) as f64;
        println!(
            "| {lang} | {} | {} | {} | {:.1}% | {:.1}% | {:.0} |",
            r.phrases,
            r.ceiling,
            r.correct_of_ceiling,
            pct(r.correct_of_ceiling, r.ceiling),
            pct(r.correct, r.phrases),
            r.time.as_secs_f64() * 1000.0 / r.phrases.max(1) as f64
        );
    }
}

/// The context of the eval PC of `voice_eval` (programs, pages, devices the eval phrases name).
fn eval_context() -> decka_core::voice::tools::Context {
    use decka_core::voice::tools::{ActionRef, AppRef, ButtonRef, Context, PageRef};
    let app = |n: &str| AppRef { name: n.into(), program: format!("C:\\Apps\\{}.exe", n.to_lowercase().replace(' ', "")) };
    Context {
        lang: String::new(),
        actions: vec![ActionRef { id: "mute-mic".into(), name: "Mute mic".into() }],
        buttons: vec![ButtonRef { label: "Mute mic".into(), action_id: "mute-mic".into() }],
        apps: ["Calculator", "Spotify", "Discord", "Google Chrome", "Notepad", "Steam", "Telegram"].iter().map(|n| app(n)).collect(),
        pages: ["Main", "Streaming", "Media"].iter().map(|n| PageRef { id: n.to_lowercase(), name: (*n).into() }).collect(),
        confirm_actions: vec![],
        vision_ready: false,
        vision_off: false,
        ha: vec![("light.bedroom".into(), "Bedroom light".into()), ("light.kitchen".into(), "Kitchen light".into())],
        no_reply: true,
        heavy: vec![],
        memory: vec![],
        weather_place: None,
        guide_running: false,
        lyrics_open: false,
        speech_interrupted: false,
        full_pages: vec![],
        current_page: None,
        guarded: Vec::new(),
        show_desktop: None,
        without: None,
        lists: Vec::new(),
        last_done: None,
    }
}
