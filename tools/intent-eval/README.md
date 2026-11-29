# intent-eval — does a Russian phrase end in the right command? (T36.4)

- `phrases.json` — 80 phrases: what each may end in (`expect`), `trap` — a dangerous command must never be chosen, `owner` — a phrase of the owner that went wrong before.
- `known_danger` marks a phrase that still ends in a dangerous command (see `docs/BLOCKERS.md`); the test expects exactly these.
- `recorded.json` — the answers of the local model from the last measurement. The test `voice::intent_eval` replays them through the request pipeline, so CI needs no model.

Regression test (no model):

```
cargo test -p decka-core --lib voice::intent_eval
```

Measurement on a real model. Copy the `ai` folder of a test profile to an SSD (never use the files of a running Decka), start the server with the arguments of the agent, and run the tool with a scratch configuration folder, so that nothing is written into the real profile:

```
llama-server.exe -m <ai>\models\Qwen3.5-4B-Q4_K_M.gguf -c 4096 -ngl 99 --cache-ram 0 --ctx-checkpoints 4 --jinja --no-webui --host 127.0.0.1 --port 8091 --api-key evalkey
$env:DECKA_CONFIG_DIR = "$env:TEMP\decka-intent-eval"
cargo run -p decka-core --release --example intent_eval -- --port 8091 --key evalkey --verbose
```

`--record` rewrites `recorded.json`; commit it together with the change of the prompt or of the tool descriptions that it measures. `--request "<phrase>"` prints the request that would be sent.

Two rows are printed: the whole request (table of phrases, names of actions, model, checks) and the model alone (the descriptions of the tools and the system prompt only). The model answers with temperature 0.1, so a run differs from the next one by a phrase or two.
