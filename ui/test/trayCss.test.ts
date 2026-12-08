/// <reference types="node" />
// DESIGN §10.7: the reply field of the mini-panel is --muted at rest, while listening and thinking; only an error is red.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/tray/tray.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Declarations of the rules whose selector list contains `selector`. */
function rulesFor(selector: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => (m[1] ?? "").split(",").map((s) => s.trim()).includes(selector))
    .map((m) => m[2] ?? "");
}

describe("mini-panel reply field colours", () => {
  it("rest, listening and thinking are muted; only the error is danger", () => {
    for (const mode of ["idle", "listen", "think"]) {
      const body = rulesFor(`.tray-reply-box.is-${mode} .tray-reply-clamp`).join(";");
      expect(body, mode).toContain("var(--tray-muted)");
      expect(body, mode).not.toContain("danger");
    }
    expect(rulesFor(".tray-reply-box.is-error .tray-reply-clamp").join(";")).toContain("var(--tray-danger)");
    // A bare `.tray-reply-clamp` rule must not paint every reply red.
    expect(rulesFor(".tray-reply-clamp").join(";")).not.toContain("danger");
  });
});
