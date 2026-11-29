/// <reference types="node" />
// T35.1b: the island background is ~0.8 translucent without blur; text and cover stay opaque.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/island/island.css", import.meta.url), "utf8");

describe("island panel opacity (T35.1b)", () => {
  it("theme backgrounds have alpha ~0.8 (acrylic variant excluded) and no backdrop-filter blur", () => {
    const base = css.split("T26.F.3: acrylic")[0] ?? "";
    const alphas = [...base.matchAll(/--island-bg:\s*rgba\([^)]*,\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(alphas.length).toBe(2);
    for (const a of alphas) {
      expect(a).toBeGreaterThanOrEqual(0.75);
      expect(a).toBeLessThanOrEqual(0.85);
    }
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
