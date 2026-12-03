import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { setLanguage } from "@decka/shared";
import VoiceScreen, { ringStateFromVoice } from "../src/voice/VoiceScreen";

describe("T48.5 Phone VoiceScreen with RingFace", () => {
  it("maps VoiceInfo phases to RingState with Decka captions", () => {
    setLanguage("ru");
    expect(ringStateFromVoice(null, { recording: false })).toEqual({
      ringState: "idle",
      caption: "Скажи «Декка»",
      isListening: false,
      isConfirm: false,
    });
    expect(ringStateFromVoice({ state: "listening", heard: "Привет" }, { recording: true })).toEqual({
      ringState: "listen",
      caption: "Привет",
      isListening: true,
      isConfirm: false,
    });
    expect(ringStateFromVoice({ state: "thinking", heard: "Погода?" }, { recording: false })).toEqual({
      ringState: "think",
      caption: "Думаю…",
      heard: "Погода?",
      isListening: false,
      isConfirm: false,
    });
    expect(
      ringStateFromVoice({ state: "confirm", confirm: { text: "Открыть Spotify?" } }, { recording: false }),
    ).toEqual({
      ringState: "ask",
      caption: "Открыть Spotify?",
      heard: undefined,
      isListening: false,
      isConfirm: true,
    });
    expect(ringStateFromVoice({ state: "done", reply: "Включаю музыку" }, { recording: false })).toEqual({
      ringState: "happy",
      caption: "Включаю музыку",
      heard: undefined,
      isListening: false,
      isConfirm: false,
    });
    expect(ringStateFromVoice({ state: "error" }, { recording: false })).toEqual({
      ringState: "error",
      caption: "Не получилось",
      heard: undefined,
      isListening: false,
      isConfirm: false,
    });
    setLanguage("en");
  });

  it("renders full-screen RingFace in VoiceScreen with accessible Close & Stop/Confirm actions", () => {
    setLanguage("en");
    const listenHtml = renderToStaticMarkup(
      <VoiceScreen
        voice={{ state: "listening" }}
        recording={true}
        level={0.6}
        onStop={() => {}}
        onClose={() => {}}
      />,
    );
    expect(listenHtml).toContain("voice-screen");
    expect(listenHtml).toContain('data-ring-state="listen"');
    expect(listenHtml).toContain('data-ring-variant="phone"');
    expect(listenHtml).toContain("Stop");
    expect(listenHtml).toContain('aria-label="Close"');

    const askHtml = renderToStaticMarkup(
      <VoiceScreen
        voice={{ state: "confirm", confirm: { text: "Open Spotify?" } }}
        recording={false}
        level={0}
        onStop={() => {}}
        onClose={() => {}}
      />,
    );
    expect(askHtml).toContain('data-ring-state="ask"');
    expect(askHtml).toContain("Open Spotify?");
    expect(askHtml).toContain("Yes");
    expect(askHtml).toContain("No");
  });
});
