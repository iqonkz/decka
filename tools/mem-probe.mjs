// T54.3: the memory of Aisana by process (Private Bytes): at rest, during a command and 70 s after it, in the mode
// `commands` or `ai` (DATA_MODEL.md 12.2 "С 0.81.0": the budget of `commands` is <= 300 MB at rest, <= 700 MB in all
// during a command and at most rest + 50 MB 70 s after it; M54: the recognition of `commands` runs on the processor). A test copy (docs/TESTING.md 4) with its own folders; no key is pressed: the command goes through
// the test hook of the copy (`DECKA_TEST_PRESS`, the file `test-press`) with a WAV instead of the microphone.
//
//   node tools/mem-probe.mjs --mode commands|ai --profile <folder> --wav <16 kHz mono wav> [--lang ru] [--port 19281] [--rest 40]
//
// The profile holds `AppData\Local\Decka\ai\` (a copy of the voice files) and gets `config\` here. Only processes of
// the built exe (`target\release\decka-agent.exe`) and their children are measured and stopped.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The group of a process in the table: the agent, its WebView2, the wake word, the recognition, the model. */
export function group(p) {
  if (p.name.startsWith("msedgewebview2")) return "webview2";
  if (p.name.startsWith("whisper-server")) return "recognition";
  if (p.name.startsWith("llama-server")) return "llama-server";
  if (p.name.startsWith("decka") || p.name.startsWith("aisana")) return p.type === "wake" ? "wake word" : p.type === "tts" ? "voice reply" : "agent";
  return p.name.replace(/\.exe$/, "");
}

/** MB per group, and `total`. */
export function sum(list) {
  const by = {};
  for (const p of list) by[group(p)] = (by[group(p)] ?? 0) + p.mb;
  by.total = list.reduce((s, p) => s + p.mb, 0);
  // Pages actually in memory: whisper.cpp commits buffers it never touches, Private Bytes count them, this does not.
  by["working set"] = list.reduce((s, p) => s + (p.ws ?? 0), 0);
  return by;
}

async function main() {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : fallback;
  };
  const mode = option("--mode");
  const profile = option("--profile");
  const wav = option("--wav");
  const port = option("--port", "19281");
  const rest = Number(option("--rest", "40"));
  if (!["commands", "ai"].includes(mode) || !profile || !wav) {
    console.error("usage: node tools/mem-probe.mjs --mode commands|ai --profile <folder> --wav <file> [--port 19281] [--rest 40]");
    process.exit(2);
  }
  const exe = join(repo, "target", "release", "decka-agent.exe");
  const root = resolve(profile);
  const config = join(root, "config");
  mkdirSync(config, { recursive: true });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const healthy = async () => {
    try {
      return (await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1000) })).ok;
    } catch {
      return false;
    }
  };
  if (await healthy()) {
    console.error(`something answers on port ${port} already: not touching it`);
    process.exit(2);
  }
  // The voice on in the mode asked for, the wake word on (it always runs), a hotkey nobody presses. No follow-up
  // listening: the test copy would hear its WAV again after every answer and never fall quiet.
  writeFileSync(join(config, "config.json"), JSON.stringify({ port: Number(port), bind: "127.0.0.1" }));
  writeFileSync(join(config, "voice.json"), JSON.stringify({ mode, hotkey: ["ctrl", "alt", "shift", "f11"], keepLoaded: false, unloadAfterMin: 10, speak: false, followUpSec: 0, speechLangs: [option("--lang", "ru")] }));
  writeFileSync(join(config, "wake.json"), JSON.stringify({ enabled: true, sensitivity: "medium" }));
  const env = {
    ...process.env,
    USERPROFILE: root,
    LOCALAPPDATA: join(root, "AppData", "Local"),
    APPDATA: join(root, "AppData", "Roaming"),
    DECKA_CONFIG_DIR: config,
    DECKA_BIND: "127.0.0.1",
    WEBVIEW2_USER_DATA_FOLDER: join(root, "webview2"),
    DECKA_VOICE_WAV: resolve(wav),
    DECKA_TEST_PRESS: "1",
  };
  const voiceLog = () => (existsSync(join(config, "logs", "voice.log")) ? readFileSync(join(config, "logs", "voice.log"), "utf8") : "");
  const ps = (script) => spawnSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }).stdout.trim();
  const tree = () => {
    const script = `$all = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,ExecutablePath,PrivatePageCount,WorkingSetSize,CommandLine
$roots = @($all | Where-Object { $_.ExecutablePath -eq '${exe}' })
$ids = New-Object System.Collections.Generic.HashSet[int]
foreach ($r in $roots) { [void]$ids.Add([int]$r.ProcessId) }
do { $n = $ids.Count; foreach ($p in $all) { if ($ids.Contains([int]$p.ParentProcessId)) { [void]$ids.Add([int]$p.ProcessId) } } } while ($ids.Count -gt $n)
$all | Where-Object { $ids.Contains([int]$_.ProcessId) } | ForEach-Object { "$($_.ProcessId);$($_.ParentProcessId);$($_.Name);$([math]::Round($_.PrivatePageCount/1MB));$([math]::Round($_.WorkingSetSize/1MB));$(if($_.CommandLine -match '--(wake|tts)-worker'){$Matches[1]})" }`;
    return ps(script)
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => {
        const [pid, parent, name, mb, ws, type] = l.split(";");
        return { pid: Number(pid), parent: Number(parent), name, mb: Number(mb), ws: Number(ws), type };
      });
  };

  const child = spawn(exe, ["--minimized"], { env, detached: true, stdio: "ignore" });
  child.unref();
  for (let i = 0; i < 150 && !(await healthy()); i++) await sleep(200);
  const rows = [];
  try {
    await sleep(rest * 1000);
    rows.push(["at rest", sum(tree())]);
    // The command: the peak while it runs (the recognition loads, hears, the command is done).
    const mark = voiceLog().length;
    const began = Date.now();
    writeFileSync(join(config, "test-press"), "");
    let peak = { total: 0 };
    let end = null;
    while (end === null && Date.now() - began < 180_000) {
      const now = sum(tree());
      if (now.total > peak.total) peak = now;
      const added = voiceLog().slice(mark);
      if (/-> Done/.test(added)) end = "done";
      else if (/-> Failed/.test(added)) end = "failed";
      await sleep(250);
    }
    rows.push([`during the command (${end ?? "no end"}, ${((Date.now() - began) / 1000).toFixed(1)} s)`, peak]);
    await sleep(70_000);
    rows.push(["70 s after", sum(tree())]);
  } finally {
    for (const p of tree()) ps(`Stop-Process -Id ${p.pid} -Force -Confirm:$false -ErrorAction SilentlyContinue`);
  }
  const groups = ["agent", "webview2", "wake word", "recognition", "llama-server", "voice reply"];
  const extra = [...new Set(rows.flatMap(([, r]) => Object.keys(r)))].filter((k) => k !== "total" && k !== "working set" && !groups.includes(k));
  const columns = [...groups, ...extra, "total", "working set"];
  console.log(`mode ${mode}: Private Bytes, MB; "working set" = all processes, pages in memory`);
  console.log(`| moment | ${columns.join(" | ")} |`);
  console.log(`|---|${columns.map(() => "---").join("|")}|`);
  for (const [moment, r] of rows) console.log(`| ${moment} | ${columns.map((c) => r[c] ?? 0).join(" | ")} |`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
