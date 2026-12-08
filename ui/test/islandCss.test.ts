/// <reference types="node" />
// Owner 2026-12-08 (replaces T35.1b ~0.8): without blur the island background is opaque, DESIGN §10.1 `--panel`,
// so the text of the window behind never shows through; only the acrylic variant (system blur) stays tinted.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/island/island.css", import.meta.url), "utf8");

describe("island panel opacity", () => {
  it("theme backgrounds are the opaque §10.1 panel colours (acrylic variant excluded), no css blur", () => {
    const base = css.split("T26.F.3: acrylic")[0] ?? "";
    const bgs = [...base.matchAll(/--island-bg:\s*([^;]+);/g)].map((m) => m[1]?.trim());
    expect(bgs).toEqual(["#181b21", "#ffffff"]);
    expect(css).toContain("backdrop-filter: none");
  });

  it("no opacity declaration on a panel-level compact rule", () => {
    const rules = [...css.matchAll(/(^|\n)(\.island-compact[^{,]*?)\s*\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, , selector = "", body = ""] of rules) {
      const panelLevel = /^\.island-compact(\.[\w-]+|:[\w-]+)*$/.test(selector.trim());
      if (panelLevel) expect(body, selector).not.toMatch(/(^|;|\s)opacity\s*:/);
    }
  });

  it("island panel and tab have no box-shadow, straight top notch, and 0.6 pinned paused opacity (T35.1c)", () => {
    expect(css).toContain("--island-border: color-mix(in srgb, var(--island-muted) 14%, transparent)");
    expect(css).toMatch(/\.island-panel\s*\{[^}]*box-shadow:\s*none/s);
    expect(css).not.toMatch(/\.island-host\[data-island-theme="light"\]\s+\.island-panel\s*\{[^}]*box-shadow/s);
    expect(css).not.toContain(".island-notch-ear");
    expect(css).toMatch(/\.island-compact\.island-notch\s*\{[^}]*border-top:\s*0;[^}]*border-radius:\s*0 0 20px 20px/s);
    expect(css).toMatch(/\.island-compact-text\.is-paused-pinned[\s\S]*?opacity:\s*0\.6/);
  });
});
