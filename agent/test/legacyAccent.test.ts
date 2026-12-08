/// <reference types="node" />
// 0.80.1: the old violet accent #7c5cff no longer paints the interface (DESIGN §10.1: --accent, default #49C9F4).
// It stays only where it is data, not a look: the migration from the old default, the ready colours of the colour
// pickers, and the default colour of new buttons.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const DIRS = ["agent/src", "ui/src", "client/src", "shared/src", "tools/voice-shots"];
const OLD = /#7c5cff|124,\s*92,\s*255/i;

/** Files allowed to name the old accent, and why. */
const ALLOWED: Record<string, string> = {
  "agent/src/accent.ts": "migration of the old default accent to #49C9F4",
  "agent/src/tabs/AppearanceTab.tsx": "ready colours of the accent picker",
  "agent/src/ui/ColorPicker.tsx": "ready colours of the colour picker",
  "agent/src/ui/colorUtils.ts": "fallback of the colour picker input",
  "agent/src/tabs/LayoutTab.tsx": "default colour of a button and its ready colours",
  "shared/src/insertSet.ts": "default colour of inserted buttons",
  "shared/src/layout.ts": "documented default of the data field",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name === "dist") return [];
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|css)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("old accent #7c5cff", () => {
  it("appears only in the files of the explicit list", () => {
    const found = DIRS.flatMap((d) => files(join(root, d)))
      .filter((path) => OLD.test(readFileSync(path, "utf8")))
      .map((path) => relative(root, path).replace(/\\/g, "/"));
    expect(found.filter((f) => !(f in ALLOWED))).toEqual([]);
  });
});
