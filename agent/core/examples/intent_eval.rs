//! T36.4: how often the local model ends a Russian phrase in the right command (`tools/intent-eval/phrases.json`).
//! Every phrase is measured twice: through the whole path of a request (table, names, model, checks) and with the model
//! alone. Nothing is run. The `llama-server` is started by hand (see `tools/intent-eval/README.md`):
//!
//!   cargo run -p decka-core --release --example intent_eval -- --port <p> --key <k> [--record] [--verbose]

use std::collections::BTreeMap;

use decka_core::voice::intent_eval::{cases, context, model_alone, run, table, Outcome, LANG};
use decka_core::voice::llm::ask_at;

#[tokio::main(flavor = "multi_thread")]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let get = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let port: u16 = get("--port").and_then(|p| p.parse().ok()).expect("--port");
    let key = get("--key").unwrap_or_default();
    let flag = |name: &str| args.iter().any(|a| a == name);
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/intent-eval");
    let cases = cases(&std::fs::read_to_string(dir.join("phrases.json")).expect("phrases")).expect("phrases parse");
    let (table, ctx) = (table(), context());
    // The request of one phrase as JSON, to try descriptions against the server by hand.
    if let Some(phrase) = get("--request") {
        println!("{}", decka_core::voice::llm::request_body(&phrase, &ctx, LANG));
        return;
    }
    let handle = tokio::runtime::Handle::current();
    let mut recorded: BTreeMap<String, Vec<serde_json::Value>> = BTreeMap::new();
    let mut totals = [(0usize, 0usize, 0usize, 0usize); 2]; // correct, dangerous, traps correct, by table
    let mut slowest = std::time::Duration::ZERO;
    for case in &cases {
        let mut answers = Vec::new();
        let whole: Outcome = tokio::task::block_in_place(|| {
            run(case, &table, &ctx, |text, ctx| {
                let began = std::time::Instant::now();
                let answer = handle.block_on(ask_at(port, &key, text, ctx, LANG));
                slowest = slowest.max(began.elapsed());
                answers.push(answer.as_ref().map_or_else(|| serde_json::json!({}), |(c, _)| serde_json::json!({ "tool": c.tool, "args": c.args })));
                answer
            })
        });
        if !answers.is_empty() {
            recorded.insert(case.say.clone(), answers);
        }
        let raw = ask_at(port, &key, &case.say, &ctx, LANG).await.map(|(c, _)| c);
        let alone = model_alone(case, &table, &ctx, raw.clone());
        for (i, out) in [&whole, &alone].into_iter().enumerate() {
            totals[i].0 += usize::from(out.correct);
            totals[i].1 += usize::from(out.dangerous);
            totals[i].2 += usize::from(case.trap && out.correct);
            totals[i].3 += usize::from(out.asked == 0);
        }
        if flag("--verbose") && (!whole.correct || !alone.correct) {
            let mark = |o: &Outcome| format!("{}{}", if o.correct { "ok" } else if o.dangerous { "DANGER " } else { "wrong " }, if o.correct { String::new() } else { o.label.clone().unwrap_or_else(|| "nothing".into()) });
            println!("{} | asked {} | whole: {} | model: {} | wanted {:?} | raw {:?}", case.say, whole.asked, mark(&whole), mark(&alone), case.expect, raw.map(|c| format!("{} {}", c.tool, c.args)));
        }
    }
    let n = cases.len();
    let traps = cases.iter().filter(|c| c.trap).count();
    println!("\n| path | phrases | correct | accuracy | traps correct | dangerous errors | without the model |");
    println!("|---|---|---|---|---|---|---|");
    for (name, (correct, danger, trap_ok, by_table)) in ["whole request", "model alone"].into_iter().zip(totals) {
        println!("| {name} | {n} | {correct} | {:.1}% | {trap_ok}/{traps} | {danger} | {by_table} |", correct as f64 * 100.0 / n as f64);
    }
    println!("slowest answer of the model: {} ms", slowest.as_millis());
    if flag("--record") {
        std::fs::write(dir.join("recorded.json"), serde_json::to_string_pretty(&recorded).expect("json") + "\n").expect("recorded.json");
        println!("recorded.json: {} phrases", recorded.len());
    }
}
