// Generates Aisana moon-ring icons from the aisana-ring-reference.html CONFIG frame:
// - PC icons (32, 64, 128, 128@2x, icon.png 512, icon.ico 16..256)
// (the Android icons and splash are made by tools/render-android-icons.mjs)
// - Web favicon / PWA icons (32, 192, 512)
// - 24x24 tray icons (.png + 2304-byte .rgba) for idle, listen, think, error, muted
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { decodePng } from "./lib/png-diff.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error("Chrome or Edge not found: set CHROME_PATH");

const work = mkdtempSync(join(tmpdir(), "aisana-icons-"));

function makeHtml(size, stateKey, mode, bg) {
  return `<!doctype html><meta charset="utf-8">
<body style="margin:0;overflow:hidden;background:${bg === "black" ? "#000" : "transparent"}">
<canvas id="c" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px"></canvas>
<script>
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const hslStr = (h, s, l, a = 1) => \`hsla(\${h.toFixed(1)}, \${clamp(s,0,100).toFixed(1)}%, \${clamp(l,0,100).toFixed(1)}%, \${clamp(a,0,1).toFixed(3)})\`;
const STATES = {
  idle: { hsl: [195, 88, 62], moonPhase: 0.36, squircle: 0 },
  listen: { hsl: [190, 95, 68], moonPhase: 0.88, squircle: 0.55 },
  think: { hsl: [268, 84, 66], moonPhase: 0.50, squircle: 0 },
  error: { hsl: [4, 86, 58], moonPhase: 0.42, squircle: 0 },
  muted: { hsl: [215, 14, 52], moonPhase: 0.24, squircle: 0 },
};
const opt = {
  crescentCenterAngle: -Math.PI * 0.72,
  litWidthBoost: 1.55,
  shadowWidthMin: 0.28,
  trayShadowWidthMin: 0.14,
  earthshineAlphaDark: 0.20,
  earthshineHueShift: 12,
  innerWashAlphaDark: 0.24,
  haloOuterRadiusRatio: 1.18,
  haloAlphaDark: 0.13,
};
const c = document.getElementById("c");
const ctx = c.getContext("2d");
const S = ${size};
const isTray = ${mode === "tray"};
const isBg = ${bg === "tile"};
const cfg = STATES[${JSON.stringify(stateKey)}];
const [h, s, l] = cfg.hsl;
const cx = S / 2, cy = S / 2;
if (isBg) {
  const rad = S * 0.22;
  ctx.beginPath();
  ctx.roundRect(0, 0, S, S, rad);
  ctx.fillStyle = "#06080c";
  ctx.fill();
}
const R = S * (isTray ? 0.39 : ${mode === "fg" ? 0.28 : 0.34}) * 0.98;
const baseW = isTray ? 2.1 * (S / 24) : S * 0.038;
const moonAmt = 0.80;

function optics(a, phase) {
  const align = Math.cos(a - opt.crescentCenterAngle);
  const cs = (1 - phase) * moonAmt;
  const litRaw = clamp(0.5 + align * 0.62 + (phase - 0.5) * 1.08, 0, 1);
  const lf = Math.pow(litRaw, isTray ? 1.7 : 1.35);
  const minW = isTray ? opt.trayShadowWidthMin : opt.shadowWidthMin;
  const maxW = lerp(1, opt.litWidthBoost, cs);
  const widthMult = lerp(1, lerp(minW, maxW, lf), cs);
  const ea = isTray ? 0.05 : opt.earthshineAlphaDark;
  const alpha = lerp(1, lerp(ea, 1, lf), cs);
  return { alpha, widthMult, earthshineMix: (1 - lf) * cs };
}

ctx.lineCap = "round";
ctx.lineJoin = "round";
// Without the tile the face is still opaque (the tile colour, out to the thin side of the ring): only the background
// around the ring and the glow stay transparent.
if (!isTray && !isBg && ${bg === "transparent"}) {
  ctx.beginPath(); ctx.arc(cx, cy, R + baseW * 0.3, 0, TAU);
  ctx.fillStyle = "#06080c";
  ctx.fill();
}
if (!isTray) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.985, 0, TAU); ctx.clip();
  const po = (1 - cfg.moonPhase) * 0.62;
  const gx = cx + Math.cos(opt.crescentCenterAngle) * R * po;
  const gy = cy + Math.sin(opt.crescentCenterAngle) * R * po;
  const g = ctx.createRadialGradient(gx, gy, R * 0.08, gx, gy, R * (1.05 + cfg.moonPhase * 0.35));
  const wa = opt.innerWashAlphaDark * moonAmt;
  g.addColorStop(0, hslStr(h, s * 0.72, Math.min(92, l + 12), wa));
  g.addColorStop(0.55, hslStr(h, s * 0.60, l, wa * 0.32));
  g.addColorStop(1, hslStr(h, s * 0.50, l, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
}

const passes = [
  { widthMult: 3.4 * 0.95, alpha: 0.13 * 0.95 },
  { widthMult: 1.9 * 0.95, alpha: 0.28 * 0.95 },
  { widthMult: 1.0, alpha: 1.0 },
];
const segs = isTray ? 48 : 160;
if (${JSON.stringify(stateKey)} === "think" && isTray) {
  const comets = [{ dir: 1, offset: 0, len: 1.15 }, { dir: -1, offset: 2.1, len: 1.05 }, { dir: 1, offset: 4.2, len: 0.75 }];
  for (const pass of passes) {
    ctx.lineWidth = baseW * pass.widthMult;
    for (const cm of comets) {
      for (let i = 0; i < 14; i++) {
        const f0 = i / 14, f1 = (i + 1) / 14;
        const a0 = cm.offset - cm.dir * cm.len * f0, a1 = cm.offset - cm.dir * cm.len * f1;
        const o = optics(a0, cfg.moonPhase);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
        ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
        ctx.strokeStyle = hslStr(h, s, l + (1 - f0) * 10, Math.pow(1 - f0, 1.7) * pass.alpha * lerp(0.55, 1, o.alpha));
        ctx.stroke();
      }
    }
  }
} else {
  for (const pass of passes) {
    for (let i = 0; i < segs; i++) {
      if (${JSON.stringify(stateKey)} === "muted" && Math.floor(i / (segs / 24)) % 2 === 1) continue;
      if (${JSON.stringify(stateKey)} === "error" && i % 9 === 0) continue;
      const a0 = (i / segs) * TAU, a1 = ((i + 1.06) / segs) * TAU, aMid = (a0 + a1) * 0.5;
      const o = optics(aMid, cfg.moonPhase);
      let r = R;
      if (cfg.squircle > 0) {
        const sq = 1 / Math.pow(Math.pow(Math.abs(Math.cos(aMid)), 4) + Math.pow(Math.abs(Math.sin(aMid)), 4), 0.25);
        r *= lerp(1, sq * 0.92, cfg.squircle);
      }
      ctx.lineWidth = Math.max(0.7, baseW * pass.widthMult * o.widthMult);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
      ctx.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
      ctx.strokeStyle = hslStr(h + o.earthshineMix * opt.earthshineHueShift, s * (1 - o.earthshineMix * 0.35), l - o.earthshineMix * 6, o.alpha * pass.alpha);
      ctx.stroke();
    }
  }
}
if (!isTray) {
  const eyeDist = R * 0.30 * 1.0;
  const eyeR = R * 0.095 * 1.2;
  const eyeCol = hslStr(h, s * 0.9, Math.min(94, l + 16), 0.96);
  for (const ex of [-eyeDist, eyeDist]) {
    ctx.beginPath();
    ctx.ellipse(cx + ex, cy, eyeR * 0.92, eyeR * 1.08, 0, 0, TAU);
    ctx.fillStyle = eyeCol;
    ctx.fill();
  }
}
</script>`;
}

function snap(name, size, stateKey, mode, bg, destRel) {
  const html = join(work, `${name}.html`);
  const dest = join(root, destRel);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(html, makeHtml(size, stateKey, mode, bg));
  try {
    execFileSync(CHROME, [
      "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--no-first-run",
      `--user-data-dir=${join(work, "profile")}`,
      "--default-background-color=00000000", `--window-size=${size},${size}`, `--screenshot=${dest}`, pathToFileURL(html).href,
    ], { stdio: "ignore", timeout: 60_000 });
  } catch (e) {
    if (!existsSync(dest)) throw e;
  }
  return dest;
}

function buildIco(pngFilesAndSizes, destRel) {
  const entries = pngFilesAndSizes.map(([size, path]) => ({ size, buf: readFileSync(path) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + entries.length * 16;
  const dir = [];
  const bodies = [];
  for (const { size, buf } of entries) {
    const rec = Buffer.alloc(16);
    rec.writeUInt8(size >= 256 ? 0 : size, 0);
    rec.writeUInt8(size >= 256 ? 0 : size, 1);
    rec.writeUInt8(0, 2);
    rec.writeUInt8(0, 3);
    rec.writeUInt16LE(1, 4);
    rec.writeUInt16LE(32, 6);
    rec.writeUInt32LE(buf.length, 8);
    rec.writeUInt32LE(offset, 12);
    dir.push(rec);
    bodies.push(buf);
    offset += buf.length;
  }
  const icoPath = join(root, destRel);
  writeFileSync(icoPath, Buffer.concat([header, ...dir, ...bodies]));
}

try {
  // T57.1: the masters every other place is made from (with the tile; without the tile, transparent, with the glow)
  snap("master-tile", 1024, "idle", "tile", "tile", "docs/assets/aisana-logo-1024.png");
  snap("master-moon", 1024, "idle", "tile", "transparent", "docs/assets/aisana-moon-1024.png");

  // Web / PWA icons
  snap("web-32", 32, "idle", "tile", "tile", "client/public/favicon.png");
  snap("web-192", 192, "idle", "tile", "tile", "client/public/icon-192.png");
  snap("web-512", 512, "idle", "tile", "tile", "client/public/icon-512.png");
  // Store listing icons (F-Droid / Play, fastlane): the same 512 picture
  for (const lang of ["en-US", "ru-RU"]) copyFileSync(join(root, "client/public/icon-512.png"), join(root, `fastlane/metadata/android/${lang}/images/icon.png`));

  // Desktop Tauri icons + multi-size ICO (16..256)
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoInputs = icoSizes.map((s) => [s, snap(`ico-${s}`, s, "idle", "tile", "tile", `tools/logo-out/aisana-${s}.png`)]);
  buildIco(icoInputs, "agent/src-tauri/icons/icon.ico");
  snap("pc-32", 32, "idle", "tile", "tile", "agent/src-tauri/icons/32x32.png");
  snap("pc-64", 64, "idle", "tile", "tile", "agent/src-tauri/icons/64x64.png");
  snap("pc-128", 128, "idle", "tile", "tile", "agent/src-tauri/icons/128x128.png");
  snap("pc-256", 256, "idle", "tile", "tile", "agent/src-tauri/icons/128x128@2x.png");
  snap("pc-512", 512, "idle", "tile", "tile", "agent/src-tauri/icons/icon.png");

  // The settings window (side bar logo)
  snap("ui-96", 96, "idle", "tile", "tile", "agent/src/assets/aisana-logo-96.png");

  // Windows Store / MSIX tiles that Tauri keeps next to the icon
  for (const s of [30, 44, 71, 89, 107, 142, 150, 284, 310]) snap(`sq-${s}`, s, "idle", "tile", "tile", `agent/src-tauri/icons/Square${s}x${s}Logo.png`);
  snap("store", 50, "idle", "tile", "tile", "agent/src-tauri/icons/StoreLogo.png");

  // 24x24 tray icons (.png + .rgba)
  for (const stateKey of ["idle", "listen", "think", "error", "muted"]) {
    const pngPath = snap(`tray-${stateKey}`, 24, stateKey, "tray", "transparent", `agent/src-tauri/icons/tray/${stateKey}.png`);
    const { data } = decodePng(readFileSync(pngPath));
    writeFileSync(join(root, `agent/src-tauri/icons/tray/${stateKey}.rgba`), data);
  }
  console.log("render-aisana-icons: OK");
} finally {
  rmSync(work, { recursive: true, force: true });
}
