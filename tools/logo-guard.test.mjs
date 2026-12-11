// T57.3: the logo cannot drift apart again. Every file that shows it is listed in tools/logo-places.json; after it is
// shrunk to 64 px (or smaller, for small frames) it has to look like the master of the same size. A new picture file
// in an icon folder that is not listed is an error.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { decodePng } from "./lib/png-diff.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "tools/logo-places.json"), "utf8"));
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).split(/\r?\n/).filter(Boolean);
const TILE_MIN = 0.9;
const MOON_MIN = 0.8;

export function readBmp(buf) {
  const offset = buf.readUInt32LE(10);
  const width = buf.readInt32LE(18);
  const rawHeight = buf.readInt32LE(22);
  const bits = buf.readUInt16LE(28);
  assert.equal(bits, 24, "only 24-bit BMP");
  const height = Math.abs(rawHeight);
  const stride = Math.ceil((width * 3) / 4) * 4;
  const data = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    const row = rawHeight > 0 ? height - 1 - y : y;
    for (let x = 0; x < width; x++) {
      const at = offset + row * stride + x * 3;
      data[(y * width + x) * 4] = buf[at + 2];
      data[(y * width + x) * 4 + 1] = buf[at + 1];
      data[(y * width + x) * 4 + 2] = buf[at];
    }
  }
  return { width, height, data };
}

export function readIcoFrames(buf) {
  const count = buf.readUInt16LE(4);
  const frames = [];
  for (let i = 0; i < count; i++) {
    const size = buf.readUInt32LE(6 + i * 16 + 8);
    const at = buf.readUInt32LE(6 + i * 16 + 12);
    frames.push(decodePng(buf.subarray(at, at + size)));
  }
  return frames;
}

/** The area `rect` (pixels) of `img`, over black, averaged into `size` x `size` by 4x4 samples per pixel. */
function resample(img, rect, size) {
  const [rx, ry, rw, rh] = rect;
  const out = new Float64Array(size * size * 3);
  const SUB = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SUB; sy++) {
        for (let sx = 0; sx < SUB; sx++) {
          const px = Math.min(img.width - 1, Math.max(0, Math.floor(rx + ((x + (sx + 0.5) / SUB) / size) * rw)));
          const py = Math.min(img.height - 1, Math.max(0, Math.floor(ry + ((y + (sy + 0.5) / SUB) / size) * rh)));
          const at = (py * img.width + px) * 4;
          const a = img.data[at + 3] / 255;
          r += img.data[at] * a;
          g += img.data[at + 1] * a;
          b += img.data[at + 2] * a;
        }
      }
      out.set([r / SUB / SUB, g / SUB / SUB, b / SUB / SUB], (y * size + x) * 3);
    }
  }
  return out;
}

/** How blue-green a pixel is: the ring and the eyes are, whatever stands behind them is not. */
function cyan(px) {
  const v = new Float64Array(px.length / 3);
  for (let i = 0; i < v.length; i++) v[i] = Math.max(0, (px[i * 3 + 1] + px[i * 3 + 2]) / 2 - px[i * 3]);
  return v;
}

export function correlation(a, b) {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < n; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

const full = (img) => [0, 0, img.width, img.height];
const tileMaster = decodePng(readFileSync(join(root, "docs/assets/aisana-logo-1024.png")));
const moonMaster = decodePng(readFileSync(join(root, "docs/assets/aisana-moon-1024.png")));

/** Likeness (-1..1) of a picture to the master of its kind, both shrunk to `size`. */
export function likeness(img, place, size = Math.min(64, img.width)) {
  if (place.kind === "tile") return correlation(cyan(resample(img, full(img), size)), cyan(resample(tileMaster, full(tileMaster), size)));
  let rect;
  if (place.side) {
    const side = Math.round(Math.min(img.width, img.height) * place.side);
    rect = [(img.width - side) / 2, (img.height - side) / 2, side, side];
  } else {
    const [x, y, w, h] = place.crop;
    rect = [x * img.width, y * img.height, w * img.width, h * img.height];
  }
  return correlation(cyan(resample(img, rect, size)), cyan(resample(moonMaster, full(moonMaster), size)));
}

function pixels(file) {
  const buf = readFileSync(join(root, file));
  return file.endsWith(".bmp") ? readBmp(buf) : decodePng(buf);
}

const places = [];
for (const p of manifest.places) {
  if (p.file) places.push({ ...p, files: [p.file] });
  else places.push({ ...p, files: tracked.filter((f) => new RegExp(p.match).test(f)) });
}

for (const place of places) {
  test(`the logo in ${place.file ?? place.match} looks like the master`, () => {
    assert.ok(place.files.length > 0, "no file matches this entry");
    if (place.kind === "silhouette") return;
    for (const file of place.files) {
      if (place.kind === "ico") {
        const frames = readIcoFrames(readFileSync(join(root, file)));
        assert.ok(frames.length >= 7, `${file}: frames 16..256 expected, found ${frames.length}`);
        for (const f of frames) {
          const score = likeness(f, { kind: "tile" });
          assert.ok(score >= TILE_MIN, `${file}: the ${f.width} px frame is ${score.toFixed(2)} like the master`);
        }
        continue;
      }
      const score = likeness(pixels(file), place);
      assert.ok(score >= (place.kind === "tile" ? TILE_MIN : MOON_MIN), `${file} is ${score.toFixed(2)} like the master`);
    }
  });
}

test("every picture file in an icon folder is listed in logo-places.json", () => {
  const known = new Set(places.flatMap((p) => p.files));
  const folders = [/^agent\/src-tauri\/icons\//, /^agent\/src-tauri\/installer\//, /^client\/public\/.*\.(png|ico|svg)$/, /^client\/android\/app\/src\/main\/res\/(mipmap|drawable)[^/]*\/.*\.(png|bmp)$/, /^fastlane\/.*\/images\/icon\.png$/];
  const loose = tracked.filter((f) => folders.some((re) => re.test(f)) && /\.(png|bmp|ico|icns|svg)$/.test(f) && !known.has(f) && !manifest.exempt.some((e) => f.startsWith(e)) && !f.endsWith(".icns"));
  assert.deepEqual(loose, [], "a logo file without an entry in tools/logo-places.json");
});

test("the masters are the PC icon", () => {
  const pc = decodePng(readFileSync(join(root, "agent/src-tauri/icons/icon.png")));
  assert.ok(correlation(cyan(resample(pc, full(pc), 64)), cyan(resample(tileMaster, full(tileMaster), 64))) >= 0.97);
});
