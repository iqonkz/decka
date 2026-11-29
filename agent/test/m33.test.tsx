/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { setLanguage } from "@decka/shared";
import ReplyVoiceBlock, { type ReplyVoiceState } from "../src/tabs/ReplyVoiceBlock";
import { VOICE_COMMAND_GROUPS } from "../src/tabs/voiceCommandsData";

const SAMPLE_STATE: ReplyVoiceState = {
  engine: "piper",
  espeakInstalled: false,
  selectedByLang: { ru: "ru_RU-irina-medium" },
  voices: [
    { id: "ru_RU-irina-medium", lang: "ru", name: "Irina (medium)", sizeMb: 63, installed: false },
    { id: "en_US-amy-medium", lang: "en", name: "Amy (medium)", sizeMb: 61, installed: true },
  ],
};

describe("M33 reply voice", () => {
  it("shows Piper / Windows engine, manifest voices with sizes, espeak-ng GPL-3.0 notice, and 0.80-1.30 speed", () => {
    setLanguage("ru");
    const html = renderToStaticMarkup(
      <ReplyVoiceBlock percent={105} onChange={() => {}} initialState={SAMPLE_STATE} />,
    );
    expect(html).toContain("Голос ответа");
    expect(html).toContain("Нейросетевой (Piper)");
    expect(html).toContain("Windows");
    expect(html).toContain("espeak-ng, GPL-3.0, отдельная программа");
    expect(html).toContain("https://github.com/espeak-ng/espeak-ng");
    expect(html).toContain("Irina (medium) (63 МБ)");
    expect(html).toContain("Скачать");
    expect(html).toContain("Послушать");
    expect(html).toContain("1.05×");
    expect(html).toContain('min="80"');
    expect(html).toContain('max="130"');
    expect(html).not.toContain("Сбросить (1.05)");
  });

  it("shows Remove for installed voice, Windows hint when switched, and Reset when speed != 1.05", () => {
    setLanguage("en");
    const installedHtml = renderToStaticMarkup(
      <ReplyVoiceBlock
        percent={125}
        onChange={() => {}}
        initialState={{
          ...SAMPLE_STATE,
          espeakInstalled: true,
          selectedByLang: { ru: "ru_RU-irina-medium" },
          voices: [{ id: "ru_RU-irina-medium", lang: "ru", name: "Irina (medium)", sizeMb: 63, installed: true }],
        }}
      />,
    );
    expect(installedHtml).toContain("1.25×");
    expect(installedHtml).toContain("Reset (1.05)");
    expect(installedHtml).toContain("Remove");
    expect(installedHtml).not.toContain("espeak-ng");

    const winHtml = renderToStaticMarkup(
      <ReplyVoiceBlock percent={105} onChange={() => {}} initialState={{ ...SAMPLE_STATE, engine: "windows" }} />,
    );
    expect(winHtml).toContain("Built-in Windows speech without downloading voice models");
  });

  it("offers the voice of the interface language when answers are spoken and none of it is there (T33.1)", () => {
    setLanguage("ru");
    const render = (speak: boolean, engine: ReplyVoiceState["engine"] = "piper") =>
      renderToStaticMarkup(<ReplyVoiceBlock percent={105} onChange={() => {}} speak={speak} initialState={{ ...SAMPLE_STATE, engine }} />);
    expect(render(true)).toContain("Скачать нейросетевой голос (Русский, 63 МБ)");
    expect(render(false)).not.toContain("Скачать нейросетевой голос");
    expect(render(true, "windows")).not.toContain("Скачать нейросетевой голос");
    setLanguage("en");
    // The English voice of the sample is installed: nothing to offer.
    expect(render(true)).not.toContain("Download the neural voice");
  });

  it("does not use localStorage or hardcoded voice tables in ReplyVoiceBlock", () => {
    const src = readFileSync(new URL("../src/tabs/ReplyVoiceBlock.tsx", import.meta.url), "utf8");
    expect(src).not.toContain("localStorage");
    expect(src).not.toContain("PIPER_VOICES");
  });

  it("lists faster, slower and another voice in What can I say", () => {
    const said = VOICE_COMMAND_GROUPS.find((g) => g.id === "read_aloud")!.examples.map((e) => e.ru).join(" ");
    expect(said).toContain("Говори быстрее");
    expect(said).toContain("Смени голос");
  });
});
