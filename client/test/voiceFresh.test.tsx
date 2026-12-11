// 0.81.0: two requests in a row: the second "Listening" shows nothing of the first one.
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("../src/app/controller", () => ({ sendVoice: () => true, onVoiceError: () => {}, onPcLeave: () => {} }));
vi.mock("../src/voice/capture", () => ({ startAudioCapture: async () => ({ stop: () => {} }) }));
vi.stubGlobal("window", { setTimeout: () => 0, clearTimeout: () => {} });

const { startVoice, cancelVoice, useVoiceState } = await import("../src/voice/api");
const { setState } = await import("../src/store/store");

function Probe() {
  const v = useVoiceState();
  return <p>{v ? `${v.heard ?? ""}|${v.reply ?? ""}` : "clean"}</p>;
}
const shown = () => renderToStaticMarkup(<Probe />);
const pcSays = (voice: unknown) => setState({ state: { voice } as never });

describe("a new request starts clean", () => {
  it("hides the answer of the request before until the PC speaks of the new one", async () => {
    pcSays({ state: "done", id: "1111111111111111", source: "phone", heard: "what eats memory", reply: "Chrome 2 GB" });
    expect(shown()).toContain("Chrome 2 GB");
    await startVoice("tap");
    expect(shown()).toBe("<p>clean</p>");
    pcSays({ state: "listening", id: "2222222222222222", source: "phone" });
    expect(shown()).toBe("<p>|</p>");
    cancelVoice();
  });
});
