import { describe, expect, test } from "vitest";
import { FACE_GLOW_VALUES, insertItem, resolveFaceGlow, sizeAllowed, validateLayout, type LayoutFile, type LayoutItem, type Page } from "../src";

// M48 (T48.6): the assistant widget (DATA_MODEL.md 3.2 rule 13); the same messages as validate.rs.
describe("the assistant widget", () => {
  const grid = { cols: 8, rows: 5 };
  const baseDisplay: LayoutFile["display"] = {
    dimAfterSec: 60,
    dimLevel: 0.3,
    sleepAfterSec: 600,
    pixelShift: true,
    night: { enabled: false, from: "23:00", to: "07:00" },
  };
  const at = (id: string, x: number, w = 3, h = 2): LayoutItem => ({ id, kind: "assistant", x, y: 0, w, h });
  const check = (pages: Page[]): string[] =>
    validateLayout({ version: 1, grid, display: baseDisplay, pages } as LayoutFile, { version: 1, actions: {} }).map((i) => i.message);

  test("sizes are 2x3, 2x4, 3x2 and 4x2 only", () => {
    for (let w = 1; w <= 5; w++) {
      for (let h = 1; h <= 5; h++) {
        const ok = [[2, 3], [2, 4], [3, 2], [4, 2]].some(([a, b]) => a === w && b === h);
        expect(sizeAllowed("assistant", w, h, grid), `${w}x${h}`).toBe(ok);
      }
    }
  });

  test("one per page, one on each page is fine", () => {
    expect(check([{ id: "main", name: "Main", items: [at("a", 0), at("b", 4)] }])).toEqual(["One assistant per page"]);
    expect(check([{ id: "main", name: "Main", items: [at("a", 0)] }, { id: "two", name: "Two", items: [at("b", 0)] }])).toEqual([]);
  });

  test("never in a popup group", () => {
    expect(check([{ id: "main", name: "Main", items: [] }, { id: "grp", name: "Group", popup: true, items: [at("a", 0)] }])).toEqual(["the assistant cannot be in a popup group"]);
  });

  test("insertItem picks 2x3 in portrait and 3x2 in landscape and blocks duplicates", () => {
    const portraitLayout: LayoutFile = { version: 1, grid: { cols: 4, rows: 7 }, display: { ...baseDisplay, orientation: "portrait" }, pages: [{ id: "main", name: "Main", items: [] }] };
    const rPortrait = insertItem(portraitLayout, { version: 1, actions: {} }, "main", "widget.assistant", {}, { language: "en" });
    expect(rPortrait.ok).toBe(true);
    if (rPortrait.ok) {
      const added = rPortrait.layout.pages[0]!.items[0]!;
      expect([added.w, added.h]).toEqual([2, 3]);
      const second = insertItem(rPortrait.layout, rPortrait.actions, "main", "widget.assistant", {}, { language: "en" });
      expect(second.ok).toBe(false);
    }

    const landscapeLayout: LayoutFile = { version: 1, grid: { cols: 7, rows: 4 }, display: { ...baseDisplay, orientation: "landscape" }, pages: [{ id: "main", name: "Main", items: [] }] };
    const rLand = insertItem(landscapeLayout, { version: 1, actions: {} }, "main", "widget.assistant", {}, { language: "en" });
    expect(rLand.ok).toBe(true);
    if (rLand.ok) {
      const added = rLand.layout.pages[0]!.items[0]!;
      expect([added.w, added.h]).toEqual([3, 2]);
    }
  });

  test("resolveFaceGlow maps presets and caps bright at soft in night mode", () => {
    expect(resolveFaceGlow(undefined, false)).toBe(FACE_GLOW_VALUES.bright);
    expect(resolveFaceGlow("bright", false)).toBe(1.2);
    expect(resolveFaceGlow("soft", false)).toBe(0.5);
    expect(resolveFaceGlow("off", false)).toBe(0);
    expect(resolveFaceGlow("bright", true)).toBe(0.5);
    expect(resolveFaceGlow("soft", true)).toBe(0.5);
    expect(resolveFaceGlow("off", true)).toBe(0);
  });
});
