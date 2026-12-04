import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { setLanguage, t } from "@decka/shared";
import {
  RING_CONFIG,
  RING_STATES,
  RING_STATE_KEYS,
  RING_TRAY_STATES,
  RingFace,
  createRingRuntime,
  formatWorkCaption,
} from "../src";

describe("RingFace shared component", () => {
  it("matches DESIGN §9 defaults and all 10 states", () => {
    expect(RING_CONFIG).toEqual({
      thick: 2.5,
      glow: 1.2,
      eye: 1,
      spacing: 1,
      size: 0.96,
      speed: 1,
    });
    expect(RING_STATE_KEYS).toHaveLength(10);
    expect(RING_TRAY_STATES).toEqual(["idle", "listen", "think", "error", "muted"]);
    const rt = createRingRuntime("think", 0);
    expect(rt.target).toBe("think");
    expect(RING_STATES.think.eye).toBe("oval");
  });

  it("renders Decka captions and think mini face", () => {
    setLanguage("ru");
    const miniHtml = renderToString(<RingFace state="think" variant="mini" size={64} freezeAtSec={1.2} />);
    expect(miniHtml).toContain('data-ring-state="think"');
    expect(miniHtml).toContain('data-ring-variant="mini"');
    expect(miniHtml).toContain("width:64px;height:64px");
    expect(formatWorkCaption(t("ring.state.work"), 0.7)).toBe("Выполняю… 70%");
    setLanguage("en");
  });
});
