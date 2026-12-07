import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, byDay, frequent, candidates, nearestVerb, distance, loadTable } from "./report.mjs";

const line = (o) => JSON.stringify({ at: "2026-12-07T10:00:00Z", lang: "ru", path: "none", ms: 10, ...o });

test("a broken line is skipped, the rest is read", () => {
  const got = parse([line({ heard: "включи свет", result: "done" }), "{oops", "", line({ heard: "x", result: "failed" })].join("\n"));
  assert.equal(got.length, 2);
});

test("the share of done requests is counted per day", () => {
  const e = parse([line({ heard: "a", result: "done" }), line({ heard: "b", result: "not_understood" }), line({ at: "2026-12-08T09:00:00Z", heard: "c", result: "done" })].join("\n"));
  assert.deepEqual(byDay(e).map((d) => [d.day, d.done, d.total]), [["2026-12-07", 1, 2], ["2026-12-08", 1, 1]]);
});

test("the same failure said three times comes first", () => {
  const rows = ["ключи свет", "Ключи, свет!", "ключи свет", "что-то ещё"].map((h) => line({ heard: h, result: "not_understood" }));
  const top = frequent(parse(rows.join("\n")));
  assert.deepEqual([top[0].heard, top[0].n], ["ключи свет", 3]);
});

test("a taught pair and a word next to a verb are candidates, a known word is not", () => {
  const e = parse(
    [
      line({ heard: "вруби свет", result: "not_understood", taught: "включи свет" }),
      line({ heard: "включы свет", result: "not_understood" }),
      line({ heard: "включи свет", result: "not_understood" }),
    ].join("\n"),
  );
  const got = candidates(e);
  assert.ok(got.some((c) => c.heard === "вруби свет" && c.meant === "включи свет" && c.why === "taught"));
  assert.ok(got.some((c) => c.heard === "включы" && c.meant === "включи"));
  assert.ok(!got.some((c) => c.heard === "включи"));
});

test("a verb that two groups share equally is left alone, a word of the table too", () => {
  assert.equal(nearestVerb("xyz", { a: ["xyw"], b: ["xyv"] }), null);
  assert.equal(distance("ключи", "включи"), 1);
  const t = loadTable("ru");
  assert.ok(t.known.has("включи") && Object.keys(t.verbs).includes("turn_on"));
});
