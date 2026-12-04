import { describe, expect, test } from "vitest";
import { sizeAllowed, validateLayout, type LayoutFile, type LayoutItem, type Page } from "../src";

// M48 (T48.6): the assistant widget (DATA_MODEL.md 3.2 rule 13); the same messages as validate.rs.
describe("the assistant widget", () => {
  const grid = { cols: 8, rows: 5 };
  const at = (id: string, x: number, w = 3, h = 2): LayoutItem => ({ id, kind: "assistant", x, y: 0, w, h });
  const check = (pages: Page[]): string[] =>
    validateLayout({ version: 1, grid, display: { dimAfterSec: 60, dimLevel: 0.3, sleepAfterSec: 600, pixelShift: true, night: { enabled: false, from: "23:00", to: "07:00" } }, pages } as LayoutFile, { version: 1, actions: {} }).map((i) => i.message);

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
});
