import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { OUT, target, validWav } from "./record.mjs";

const phrases = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "phrases.json"), "utf8"));

function wav(seconds, rate = 16000) {
  const buf = Buffer.alloc(44 + Math.round(seconds * 16000) * 2);
  buf.write("RIFF", 0, "latin1"); buf.write("WAVE", 8, "latin1");
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt16LE(16, 34);
  return buf;
}

test("20 phrases in each of ru, kk, en, none empty or repeated", () => {
  for (const lang of ["ru", "kk", "en"]) {
    assert.equal(phrases[lang].length, 20, lang);
    assert.equal(new Set(phrases[lang]).size, 20, lang);
    assert.ok(phrases[lang].every((p) => p.trim().length > 1));
  }
});

test("a recording goes to <LOCALAPPDATA>/Aisana/voice-eval/owner/<lang>/NN.wav and nowhere else", () => {
  assert.equal(target("kk", 3), join(OUT, "kk", "03.wav"));
  for (const bad of [["../x", 1], ["ru", 0], ["ru", 21], ["ru", 1.5], ["toString", 1]]) assert.equal(target(...bad), null, String(bad));
});

test("only 16 kHz mono 16-bit wav of a sensible length is kept", () => {
  assert.ok(validWav(wav(2)));
  assert.ok(!validWav(wav(2, 48000)) && !validWav(wav(0.05)) && !validWav(wav(40)) && !validWav(Buffer.from("junk")));
});
