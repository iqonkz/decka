// Android launcher icons and splash, all from the PC icon masters (docs/assets/aisana-*-1024.png, T57.1):
// - adaptive foreground (art inside the 66 dp safe zone of the 108 dp layer) and a white monochrome silhouette
// - legacy ic_launcher.png (rounded tile) and ic_launcher_round.png (circle), all densities
// - splash.png in the sizes the project already has
// `node tools/render-android-icons.mjs [sheet.png]` also draws a sheet with the masks, to look at.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const res = join(root, "client/android/app/src/main/res");
const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error("Chrome or Edge not found: set CHROME_PATH");

// The art comes from the masters of tools/render-aisana-icons.mjs (the PC icon): aisana-moon-1024.png (no tile, with
// the glow) and aisana-logo-1024.png (with the tile). The monochrome layer is the silhouette aisana-glyph.svg.
const moon = pathToFileURL(join(root, "docs/assets/aisana-moon-1024.png")).href;
const tile = pathToFileURL(join(root, "docs/assets/aisana-logo-1024.png")).href;
const glyph = readFileSync(join(root, "docs/assets/aisana-glyph.svg"), "utf8").replaceAll("currentColor", "#FFFFFF");
const BG = "#06080c"; // the tile colour of the PC icon

// The ring of the master is 0.666 of its side; on the 108 dp adaptive layer it stays inside the 66 dp safe zone
// (the ring with its glow is 0.76 of the master), so the master is drawn 74 % of the layer wide.
const SAFE = 0.74;
const centered = (inner, share) =>
  `<div style="position:absolute;left:${((1 - share) / 2) * 100}%;top:${((1 - share) / 2) * 100}%;width:${share * 100}%;height:${share * 100}%">${inner}</div>`;
const img = (src) => `<img src="${src}" style="width:100%;height:100%;display:block">`;
const svgOf = (text) => text.replace("<svg ", '<svg width="100%" height="100%" ');
const layers = {
  foreground: centered(img(moon), SAFE),
  monochrome: centered(svgOf(glyph), 0.82),
  square: img(tile),
  round: `<div style="position:absolute;inset:0;border-radius:50%;background:${BG}"></div>` + centered(img(moon), 0.9),
};
const work = mkdtempSync(join(tmpdir(), "aisana-android-"));
let n = 0;
function snap(body, width, height, dest, back = "transparent") {
  const html = join(work, `${n++}.html`);
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><body style="margin:0;overflow:hidden;background:${back}"><div style="position:fixed;left:0;top:0;width:${width}px;height:${height}px">${body}</div>`);
  execFileSync(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--no-first-run", "--allow-file-access-from-files",
    `--user-data-dir=${join(work, "profile")}`, "--default-background-color=00000000", `--window-size=${width},${height}`,
    `--screenshot=${dest}`, pathToFileURL(html).href,
  ], { stdio: "ignore", timeout: 60_000 });
}

function sheet(dest) {
  const dir = join(res, "mipmap-xxxhdpi");
  const url = (name) => pathToFileURL(join(dir, `ic_launcher${name}.png`)).href;
  // A launcher shows the middle 72 of the 108 dp of the two layers, cut by its own mask.
  const masked = (radius, layer, back) =>
    `<div style="width:144px;height:144px;overflow:hidden;position:relative;border-radius:${radius};background:${back}"><img src="${url(layer)}" style="position:absolute;width:216px;height:216px;left:-36px;top:-36px"></div>`;
  const cell = (label, icon) => `<div style="display:flex;flex-direction:column;align-items:center;gap:10px">${icon}<span>${label}</span></div>`;
  const row = (title, wall, ink, tint, themed) =>
    `<div style="background:${wall};color:${ink};padding:24px 28px;font:14px system-ui"><div style="margin-bottom:14px">${title}</div><div style="display:flex;gap:34px">` +
    cell("circle", masked("50%", "_foreground", BG)) +
    cell("squircle", masked("38%", "_foreground", BG)) +
    cell("square", masked("8%", "_foreground", BG)) +
    cell("monochrome", masked("50%", "_monochrome", tint)) +
    cell("themed", `<div style="width:144px;height:144px;border-radius:50%;background:${themed};overflow:hidden"><div style="width:100%;height:100%;background:${tint};-webkit-mask:url('${url("_monochrome")}') center/216px 216px no-repeat"></div></div>`) +
    cell("ic_launcher", `<img src="${url("")}" width="144" height="144">`) +
    cell("round", `<img src="${url("_round")}" width="144" height="144">`) +
    `</div></div>`;
  snap(
    row("light wallpaper", "#dfe6ef", "#111", "#2b3d55", "#cfe3f7") + row("dark wallpaper", "#141821", "#eee", "#1d2a3a", "#a9c7e8"),
    1300, 520, resolve(dest),
  );
}

try {
  const mip = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(mip)) {
    const out = (name) => join(res, `mipmap-${d}`, `ic_launcher${name}.png`);
    const [full, small] = [Math.round(108 * k), Math.round(48 * k)];
    snap(layers.foreground, full, full, out("_foreground"));
    snap(layers.monochrome, full, full, out("_monochrome"));
    snap(layers.square, small, small, out(""));
    snap(layers.round, small, small, out("_round"));
  }
  for (const dir of readdirSync(res).filter((d) => d.startsWith("drawable"))) {
    const dest = join(res, dir, "splash.png");
    if (!existsSync(dest)) continue;
    const head = readFileSync(dest);
    const [width, height] = [head.readUInt32BE(16), head.readUInt32BE(20)];
    const side = Math.round(Math.min(width, height) * 0.36);
    const body = `<div style="width:${side}px;height:${side}px;margin:${Math.round((height - side) / 2)}px 0 0 ${Math.round((width - side) / 2)}px">${img(moon)}</div>`;
    snap(body, width, height, dest, BG);
  }
  if (process.argv[2]) sheet(process.argv[2]);
  console.log("render-android-icons: OK");
} finally {
  rmSync(work, { recursive: true, force: true });
}
