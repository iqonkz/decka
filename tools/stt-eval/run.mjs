// T36.4 / T35.4: how well speech recognition hears the phrases of `phrases.json` in the owner's own voice.
//
//   node tools/stt-eval/run.mjs --dir <folder with 01.wav .. 30.wav> --port <port of whisper-server> [--lang ru]
//
// The server is started by hand (see README.md). Recordings are never copied into the repository.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** Lower case, "ё" as "е", no punctuation: what is compared. */
export function words(text) {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Word errors between what was said and what was heard (substitutions, insertions, deletions). */
export function wordErrors(said, heard) {
  const a = words(said);
  const b = words(heard);
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
    row = next;
  }
  return { errors: row[b.length], words: a.length };
}

/** Any PCM16 WAV as 16 kHz mono WAV, which is what whisper-server takes. */
export function toWhisperWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") throw new Error("not a WAV file");
  let at = 12;
  let fmt = null;
  let data = null;
  while (at + 8 <= buf.length) {
    const id = buf.toString("ascii", at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    const body = buf.subarray(at + 8, at + 8 + size);
    if (id === "fmt ") fmt = { format: body.readUInt16LE(0), channels: body.readUInt16LE(2), rate: body.readUInt32LE(4), bits: body.readUInt16LE(14) };
    if (id === "data") data = body;
    at += 8 + size + (size & 1);
  }
  if (!fmt || !data || fmt.bits !== 16 || ![1, 0xfffe].includes(fmt.format)) throw new Error("only 16-bit PCM WAV is read");
  const frames = Math.floor(data.length / (2 * fmt.channels));
  const mono = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) sum += data.readInt16LE((i * fmt.channels + c) * 2);
    mono[i] = sum / fmt.channels;
  }
  const n = Math.floor((frames * 16000) / fmt.rate);
  const out = Buffer.alloc(44 + n * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + n * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(16000, 24);
  out.writeUInt32LE(32000, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const x = (i * fmt.rate) / 16000;
    const k = Math.floor(x);
    const v = mono[k] + ((mono[Math.min(k + 1, frames - 1)] ?? mono[k]) - mono[k]) * (x - k);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), 44 + i * 2);
  }
  return out;
}

async function main() {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const dir = arg("--dir");
  const port = arg("--port");
  const lang = arg("--lang", "ru");
  if (!dir || !port) {
    console.error("usage: node tools/stt-eval/run.mjs --dir <folder> --port <port> [--lang ru]");
    process.exit(2);
  }
  const phrases = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "phrases.json"), "utf8"));
  let errors = 0;
  let total = 0;
  let exact = 0;
  let heardFiles = 0;
  console.log("| # | said | heard | word errors |\n|---|---|---|---|");
  for (const [i, said] of phrases.entries()) {
    const file = join(dir, `${String(i + 1).padStart(2, "0")}.wav`);
    if (!existsSync(file)) continue;
    const form = new FormData();
    form.set("file", new Blob([toWhisperWav(readFileSync(file))], { type: "audio/wav" }), "voice.wav");
    for (const [k, v] of Object.entries({ language: lang, response_format: "json", temperature: "0", beam_size: "1" })) form.set(k, v);
    const res = await fetch(`http://127.0.0.1:${port}/inference`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`whisper-server: HTTP ${res.status}`);
    const heard = String((await res.json()).text ?? "").trim();
    const e = wordErrors(said, heard);
    errors += e.errors;
    total += e.words;
    exact += e.errors === 0 ? 1 : 0;
    heardFiles += 1;
    console.log(`| ${i + 1} | ${said} | ${heard} | ${e.errors} |`);
  }
  if (heardFiles === 0) throw new Error(`no recordings 01.wav .. ${phrases.length}.wav in ${dir}`);
  console.log(`\nrecordings: ${heardFiles} of ${phrases.length}; phrases heard exactly: ${exact}; word error rate: ${((errors * 100) / total).toFixed(1)}%`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
