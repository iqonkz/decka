import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toWhisperWav, wordErrors, words } from "./stt-eval/run.mjs";

test("the list has 30 different phrases", () => {
  const phrases = JSON.parse(readFileSync(new URL("./stt-eval/phrases.json", import.meta.url), "utf8"));
  assert.equal(phrases.length, 30);
  assert.equal(new Set(phrases.map((p) => words(p).join(" "))).size, 30);
});

test("word errors ignore case, punctuation and the dots of ё", () => {
  assert.deepEqual(wordErrors("Что жрёт память?", "что жрет память"), { errors: 0, words: 3 });
  assert.deepEqual(wordErrors("Сделай погромче.", "сделай по громче"), { errors: 2, words: 2 });
  assert.deepEqual(wordErrors("Открой телеграм", ""), { errors: 2, words: 2 });
});

test("a stereo 48 kHz recording becomes 16 kHz mono", () => {
  const frames = 4800;
  const wav = Buffer.alloc(44 + frames * 4);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + frames * 4, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(48000, 24);
  wav.writeUInt32LE(192000, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    wav.writeInt16LE(1000, 44 + i * 4);
    wav.writeInt16LE(3000, 46 + i * 4);
  }
  const out = toWhisperWav(wav);
  assert.deepEqual([out.readUInt16LE(22), out.readUInt32LE(24), out.readUInt32LE(40)], [1, 16000, 3200]);
  assert.equal(out.readInt16LE(44 + 100), 2000);
});
