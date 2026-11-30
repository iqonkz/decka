// M38 (0.74.0): the new voice tools in "What can you say".
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { LANGUAGES, setLanguage, t } from "@decka/shared";
import { resolveTarget } from "../src/App";
import { onShowVoiceCommands, showVoiceCommands } from "../src/tabs/showVoiceCommands";
import { VOICE_COMMAND_GROUPS } from "../src/tabs/voiceCommandsData";

/** The comparison of the phrase table: lower case, letters, marks and digits only. */
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}{}]+/gu, "");

describe("T38.2 new voice tools", () => {
  it("shows examples that the phrase table of their language understands", () => {
    const examples = VOICE_COMMAND_GROUPS.flatMap((g) => g.examples).filter((e) => e.key?.startsWith("m38."));
    expect(examples.map((e) => e.tool).sort()).toEqual(["help", "media", "mic", "read_aloud", "window", "window"]);
    for (const lang of LANGUAGES) {
      setLanguage(lang);
      const table = JSON.parse(readFileSync(resolve(__dirname, `../../shared/voice/${lang}.json`), "utf-8"));
      for (const example of examples) {
        const phrase = t(example.key!);
        const patterns: string[] = table.intents.filter((i: { tool: string }) => i.tool === example.tool).flatMap((i: { patterns: string[] }) => i.patterns);
        expect(patterns.map(plain), `${lang}: ${phrase}`).toContain(plain(phrase.replace("30", "{n}")));
      }
    }
  });

  it("opens the voice page and brings the list into view, also when it appears later", () => {
    expect(resolveTarget("voice-commands")).toEqual({ tab: "more", section: "voice" });
    const first = vi.fn();
    showVoiceCommands();
    const stop = onShowVoiceCommands(first);
    expect(first).toHaveBeenCalledTimes(1);
    showVoiceCommands();
    expect(first).toHaveBeenCalledTimes(2);
    stop();
    // Nothing is left over for a list that appears after the request was served.
    const later = vi.fn();
    onShowVoiceCommands(later)();
    expect(later).not.toHaveBeenCalled();
  });
});
