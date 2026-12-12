// T56 recording tool: 20 commands per language (ru, kk, en), said in the owner's own voice, saved as 16 kHz mono .wav
// in %LOCALAPPDATA%\Aisana\voice-eval\owner\<lang>\NN.wav. Nothing is sent anywhere: a server on 127.0.0.1 only, and the
// microphone is read by a local browser page. The recordings are not in git.
//
//   node tools/voice-eval/record/record.mjs [ru|kk|en ...]
//
// A browser window opens; the phrase is shown; Space (or the "Record" button) starts and stops a recording, Enter / Right
// goes on, Left goes back. The browser asks for the microphone as soon as the page opens.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const phrases = JSON.parse(readFileSync(join(here, "phrases.json"), "utf8"));
const page = readFileSync(join(here, "index.html"), "utf8");
export const OUT = join(process.env.LOCALAPPDATA ?? join(process.env.HOME ?? ".", ".local"), "Aisana", "voice-eval", "owner");

/** The file of phrase number `n` (1-based) of `lang`; null when the language or the number is not known. */
export function target(lang, n) {
  if (!Object.hasOwn(phrases, lang) || !Number.isInteger(n) || n < 1 || n > phrases[lang].length) return null;
  return join(OUT, lang, `${String(n).padStart(2, "0")}.wav`);
}

/** Is `buf` a 16 kHz mono 16-bit PCM wav file of a sensible length (0.2 .. 30 s)? */
export function validWav(buf) {
  if (buf.length < 44 || buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WAVE") return false;
  const [channels, rate, bits] = [buf.readUInt16LE(22), buf.readUInt32LE(24), buf.readUInt16LE(34)];
  const seconds = (buf.length - 44) / 2 / 16000;
  return channels === 1 && rate === 16000 && bits === 16 && seconds >= 0.2 && seconds <= 30;
}

const PORT = 47831;

function main() {
  const args = process.argv.slice(2);
  const langs = args.filter((l) => Object.hasOwn(phrases, l));
  const token = randomBytes(16).toString("hex");
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.searchParams.get("k") !== token) return void res.writeHead(403).end();
    if (req.method === "GET" && url.pathname === "/") {
      const data = { langs: langs.length ? langs : Object.keys(phrases), phrases, done: Object.fromEntries(Object.keys(phrases).map((l) => [l, phrases[l].map((_, i) => existsSync(target(l, i + 1)))])) };
      return void res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page.replace("__DATA__", JSON.stringify(data)));
    }
    if (req.method === "POST" && url.pathname === "/save") {
      const chunks = [];
      let size = 0;
      req.on("data", (c) => {
        size += c.length;
        if (size > 2_000_000) req.destroy();
        else chunks.push(c);
      });
      req.on("end", () => {
        const file = target(url.searchParams.get("lang") ?? "", Number(url.searchParams.get("n")));
        const body = Buffer.concat(chunks);
        if (!file || !validWav(body)) return void res.writeHead(400).end("bad recording");
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, body);
        res.writeHead(200).end("ok");
      });
      return;
    }
    res.writeHead(404).end();
  });
  // A fixed port keeps the page's origin the same between runs, so the browser remembers the microphone permission.
  server.once("error", () => server.listen(0, "127.0.0.1"));
  server.listen(args.includes("--no-open") ? 0 : PORT, "127.0.0.1");
  server.on("listening", () => {
    const link = `http://127.0.0.1:${server.address().port}/?k=${token}`;
    console.log(`Recordings go to ${OUT}\nOpen ${link}\nStop with Ctrl+C when you are done.`);
    const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
    if (chrome && !args.includes("--no-open")) spawn(chrome, ["--new-window", link], { detached: true, stdio: "ignore" }).unref();
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
