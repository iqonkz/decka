import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { setLanguage, t } from "@decka/shared";
import {
  DictationOrb,
  Island,
  RING_CONFIG,
  RING_STATES,
  RING_STATE_KEYS,
  RING_TRAY_STATES,
  RingFace,
  TrayMiniPanel,
  createRingRuntime,
  formatWorkCaption,
  onRingPointerDown,
  onRingPointerMove,
  renderRingFrame,
  ringStateFromIsland,
  snapRingRuntime,
  stepRingRuntime,
} from "../src";

describe("T48.5 RingFace component and island/tray integration", () => {
  it("matches DESIGN §9 owner defaults and all 10 states", () => {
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
    expect(RING_STATES.idle.hue).toBe(192);
    expect(RING_STATES.listen.sq).toBe(1);
    expect(RING_STATES.speak.sq).toBe(1);
    expect(RING_STATES.ask.gap).toBe(1);
    expect(RING_STATES.ask.tilt).toBeCloseTo(-0.14);
    expect(RING_STATES.muted.dash).toBe(1);
    expect(RING_STATES.sleep.alpha).toBe(0.4);
  });

  it("switches eye style through a blink and handles touch look + double-tap joy", () => {
    const rt = createRingRuntime("idle");
    const box = { left: 0, top: 0, width: 340, height: 640 };

    // Pointer move updates target gaze immediately
    onRingPointerMove(rt, 270, 200, box, 1.0);
    expect(rt.pointer).not.toBeNull();
    stepRingRuntime(rt, 0.03, 1.03, "idle", 0, false, () => 0.5);
    expect(rt.look.x).toBeGreaterThan(0);

    // Double tap within 0.35 s in idle triggers 1.5 s happy state
    expect(onRingPointerDown(rt, 170, 280, box, 2.0)).toBe(false);
    expect(onRingPointerDown(rt, 170, 280, box, 2.15)).toBe(true);
    expect(rt.target).toBe("happy");
    expect(rt.events.some((e) => e.kind === "poke")).toBe(true);
    expect(rt.events.some((e) => e.kind === "burst")).toBe(true);

    // Eye shape transitions go through blink midpoint (~0.13 s)
    stepRingRuntime(rt, 0.04, 2.19, "idle", 0, false, () => 0.5);
    expect(rt.eyeStyle).toBe("oval");
    stepRingRuntime(rt, 0.05, 2.24, "idle", 0, false, () => 0.5);
    stepRingRuntime(rt, 0.05, 2.29, "idle", 0, false, () => 0.5);
    expect(rt.eyeStyle).toBe("happy");
  });

  it("maps island events to RingState and work progress", () => {
    expect(ringStateFromIsland({ mode: "compact" })).toEqual({
      ringState: "idle",
      isError: false,
      isMusic: false,
    });
    expect(ringStateFromIsland({ mode: "expanded", voice: { active: true, phase: "listening", level: 0.4 } })).toEqual({
      ringState: "listen",
      isError: false,
      isMusic: false,
    });
    expect(ringStateFromIsland({ mode: "expanded", voice: { active: true, phase: "confirm", confirmId: "1" } })).toEqual({
      ringState: "ask",
      isError: false,
      isMusic: false,
    });
    expect(ringStateFromIsland({ mode: "expanded", voice: { active: true, phase: "loading", download: { pct: 62 } } })).toEqual({
      ringState: "work",
      progress: 0.62,
      isError: false,
      isMusic: false,
    });
    expect(ringStateFromIsland({ mode: "expanded", voice: { active: false, phase: "error" } })).toEqual({
      ringState: "error",
      isError: true,
      isMusic: false,
    });
    expect(ringStateFromIsland({ mode: "compact", playing: true, musicLevel: 0.8 })).toEqual({
      ringState: "speak",
      isError: false,
      isMusic: true,
    });
  });

  it("renders Decka captions in phone, 44 px mini, and TrayMiniPanel without Palira", () => {
    setLanguage("ru");
    const phoneHtml = renderToString(<RingFace state="work" variant="phone" progress={0.42} caption="Скачиваю голос…" />);
    expect(phoneHtml).toContain('data-ring-state="work"');
    expect(phoneHtml).toContain('data-ring-variant="phone"');
    expect(phoneHtml).toContain("Скачиваю голос… 42%");
    expect(formatWorkCaption(t("ring.state.work"), 0.7)).toBe("Выполняю… 70%");

    const miniHtml = renderToString(<RingFace state="idle" variant="mini" size={44} />);
    expect(miniHtml).toContain("width:44px;height:44px");
    expect(miniHtml).toContain("ring-face is-mini");

    const trayPanelHtml = renderToString(
      <TrayMiniPanel theme="dark" micMuted={false} faceState="ask" favorites={[]} nextEvent={null} />,
    );
    expect(trayPanelHtml).toContain("tray-ring-pill");
    expect(trayPanelHtml).toContain('data-ring-state="ask"');
    expect(trayPanelHtml).toContain("Переспрашиваю");
    expect(trayPanelHtml).not.toContain("Палира");

    const islandFaceHtml = renderToString(
      <Island
        event={{ mode: "compact" }}
        face={{ state: "work", progress: 0.42 }}
      />,
    );
    expect(islandFaceHtml).toContain('data-ring-state="work"');

    const orbFaceHtml = renderToString(
      <DictationOrb face={{ state: "speak", level: 0.7 }} />,
    );
    expect(orbFaceHtml).toContain('data-ring-state="speak"');

    const lightTrayHtml = renderToString(
      <TrayMiniPanel theme="light" micMuted={false} faceState="idle" favorites={[]} nextEvent={null} />,
    );
    expect(lightTrayHtml).toContain('data-ring-theme="light"');

    const lightIslandHtml = renderToString(
      <Island theme="light" event={{ mode: "compact" }} face={{ state: "think" }} />,
    );
    expect(lightIslandHtml).toContain('data-ring-theme="light"');

    const lightOrbHtml = renderToString(
      <DictationOrb theme="light" face={{ state: "error" }} />,
    );
    expect(lightOrbHtml).toContain('data-ring-theme="light"');
    setLanguage("en");
  });

  it("T48.8 light theme draws -24 lightness core, no inner disc, preserves muted/sleep saturation, and dark eyes", () => {
    const strokes: string[] = [];
    const fills: string[] = [];
    let radialCount = 0;
    let cleared = 0;
    const fakeCtx = {
      globalAlpha: 1,
      shadowBlur: 0,
      shadowColor: "",
      lineCap: "butt",
      lineWidth: 1,
      font: "",
      textAlign: "center",
      textBaseline: "middle",
      set strokeStyle(v: string) { strokes.push(v); },
      get strokeStyle() { return strokes[strokes.length - 1] ?? ""; },
      set fillStyle(v: string) { fills.push(v); },
      get fillStyle() { return fills[fills.length - 1] ?? ""; },
      clearRect: () => { cleared++; },
      fillRect: () => {},
      beginPath: () => {},
      arc: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      roundRect: () => {},
      ellipse: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      fillText: () => {},
      createRadialGradient: () => { radialCount++; return { addColorStop: () => {} }; },
    } as unknown as CanvasRenderingContext2D;

    const rtIdle = createRingRuntime("idle");
    snapRingRuntime(rtIdle, "idle", 1.2, 0);
    renderRingFrame(fakeCtx, rtIdle, { variant: "mini", width: 88, height: 88, dpr: 2, level: 0, theme: "light" });
    expect(cleared).toBe(1);
    expect(radialCount).toBe(0);
    expect(strokes).toContain("hsl(192,85%,38%)");
    expect(fills).toContain("hsl(192,45%,20%)");
    expect(strokes).not.toContain("hsl(192,60%,88%)");

    strokes.length = 0;
    const rtMuted = createRingRuntime("muted");
    snapRingRuntime(rtMuted, "muted", 1.2, 0);
    renderRingFrame(fakeCtx, rtMuted, { variant: "phone", width: 680, height: 1280, dpr: 2, level: 0, theme: "light" });
    expect(strokes).toContain("hsl(220,8%,48%)");
  });
});
