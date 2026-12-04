export type RingState =
  | "idle"
  | "listen"
  | "think"
  | "speak"
  | "happy"
  | "ask"
  | "error"
  | "work"
  | "muted"
  | "sleep";

export type RingVariant = "phone" | "mini" | "tray" | "widget";

export type RingTrayState = "idle" | "listen" | "think" | "error" | "muted";

export type RingEyeStyle = "oval" | "happy" | "ask" | "sad" | "half" | "sleep";

export interface RingStateSpec {
  hue: number;
  sat: number;
  lig: number;
  alpha: number;
  ringW: number;
  full: number;
  wave: number;
  pulse: number;
  comets: number;
  gap: number;
  glitch: number;
  dash: number;
  prog: number;
  disc: number;
  react: number;
  hiSpeed: number;
  breathe: number;
  hz: number;
  eye: RingEyeStyle;
  ew: number;
  eh: number;
  gx: number;
  gy: number;
  tilt: number;
  sq: number;
}

/** Owner's tuned defaults for "Кольцо" + "Круг, от голоса — мягкий квадрат" (DESIGN.md §9). */
export const RING_CONFIG = {
  thick: 2.5,
  glow: 1.2,
  eye: 1,
  spacing: 1,
  size: 0.96,
  speed: 1,
} as const;

export const RING_STATE_KEYS: readonly RingState[] = [
  "idle",
  "listen",
  "think",
  "speak",
  "happy",
  "ask",
  "error",
  "work",
  "muted",
  "sleep",
];

export const RING_TRAY_STATES: readonly RingTrayState[] = [
  "idle",
  "listen",
  "think",
  "error",
  "muted",
];

export const RING_STATES: Record<RingState, RingStateSpec> = {
  idle: {
    hue: 192, sat: 85, lig: 62, alpha: 0.85, ringW: 1, full: 1, wave: 0, pulse: 0, comets: 0,
    gap: 0, glitch: 0, dash: 0, prog: 0, disc: 0.07, react: 0, hiSpeed: 0.3, breathe: 0.012,
    hz: 0.2, eye: "oval", ew: 0.13, eh: 0.25, gx: 0, gy: 0, tilt: 0, sq: 0,
  },
  listen: {
    hue: 200, sat: 95, lig: 65, alpha: 1, ringW: 1.3, full: 1, wave: 1, pulse: 0, comets: 0,
    gap: 0, glitch: 0, dash: 0, prog: 0, disc: 0.13, react: 1, hiSpeed: 0.9, breathe: 0,
    hz: 0.2, eye: "oval", ew: 0.145, eh: 0.29, gx: 0, gy: -0.05, tilt: 0, sq: 1,
  },
  think: {
    hue: 266, sat: 80, lig: 68, alpha: 0.95, ringW: 1, full: 0.18, wave: 0, pulse: 0, comets: 1,
    gap: 0, glitch: 0, dash: 0, prog: 0, disc: 0.09, react: 0, hiSpeed: 0.3, breathe: 0,
    hz: 0.2, eye: "oval", ew: 0.12, eh: 0.17, gx: 0.12, gy: -0.17, tilt: 0, sq: 0,
  },
  speak: {
    hue: 184, sat: 85, lig: 64, alpha: 1, ringW: 1.15, full: 1, wave: 0.35, pulse: 1, comets: 0,
    gap: 0, glitch: 0, dash: 0, prog: 0, disc: 0.11, react: 1, hiSpeed: 0.5, breathe: 0,
    hz: 0.2, eye: "oval", ew: 0.13, eh: 0.22, gx: 0, gy: 0, tilt: 0, sq: 1,
  },
  happy: {
    hue: 40, sat: 95, lig: 63, alpha: 1, ringW: 1.2, full: 1, wave: 0, pulse: 0, comets: 0,
    gap: 0, glitch: 0, dash: 0, prog: 0, disc: 0.13, react: 0, hiSpeed: 0.8, breathe: 0.02,
    hz: 0.8, eye: "happy", ew: 0.15, eh: 0.1, gx: 0, gy: -0.04, tilt: 0, sq: 0,
  },
  ask: {
    hue: 300, sat: 72, lig: 70, alpha: 0.95, ringW: 1, full: 1, wave: 0, pulse: 0, comets: 0,
    gap: 1, glitch: 0, dash: 0, prog: 0, disc: 0.08, react: 0, hiSpeed: 0.15, breathe: 0.01,
    hz: 0.3, eye: "ask", ew: 0.13, eh: 0.25, gx: -0.05, gy: -0.04, tilt: -0.14, sq: 0,
  },
  error: {
    hue: 356, sat: 85, lig: 60, alpha: 0.95, ringW: 1.1, full: 1, wave: 0, pulse: 0, comets: 0,
    gap: 0, glitch: 1, dash: 0, prog: 0, disc: 0.07, react: 0, hiSpeed: 0.1, breathe: 0,
    hz: 0.2, eye: "sad", ew: 0.14, eh: 0.06, gx: 0, gy: 0.08, tilt: 0, sq: 0,
  },
  work: {
    hue: 168, sat: 80, lig: 60, alpha: 0.95, ringW: 1.15, full: 1, wave: 0, pulse: 0, comets: 0,
    gap: 0, glitch: 0, dash: 0, prog: 1, disc: 0.08, react: 0, hiSpeed: 0, breathe: 0,
    hz: 0.2, eye: "oval", ew: 0.12, eh: 0.2, gx: 0, gy: 0, tilt: 0, sq: 0,
  },
  muted: {
    hue: 220, sat: 8, lig: 72, alpha: 0.55, ringW: 0.8, full: 1, wave: 0, pulse: 0, comets: 0,
    gap: 0, glitch: 0, dash: 1, prog: 0, disc: 0.03, react: 0, hiSpeed: 0, breathe: 0.01,
    hz: 0.15, eye: "half", ew: 0.13, eh: 0.12, gx: 0, gy: 0.1, tilt: 0, sq: 0,
  },
  sleep: {
    hue: 222, sat: 50, lig: 56, alpha: 0.4, ringW: 0.7, full: 1, wave: 0, pulse: 0, comets: 0,
    gap: 0, glitch: 0, dash: 0, prog: 0, disc: 0.03, react: 0, hiSpeed: 0.05, breathe: 0.035,
    hz: 0.1, eye: "sleep", ew: 0.15, eh: 0.05, gx: 0, gy: 0.08, tilt: 0, sq: 0,
  },
};

export type RingNumericKey = Exclude<keyof RingStateSpec, "eye">;

const NUMERIC_KEYS: readonly RingNumericKey[] = [
  "hue", "sat", "lig", "alpha", "ringW", "full", "wave", "pulse", "comets",
  "gap", "glitch", "dash", "prog", "disc", "react", "hiSpeed", "breathe",
  "hz", "ew", "eh", "gx", "gy", "tilt", "sq",
];

export type RingEvent =
  | { kind: "ping"; t0: number }
  | { kind: "burst"; t0: number }
  | { kind: "poke"; t0: number; ang: number };

export interface RingRuntime {
  target: RingState;
  cur: Record<RingNumericKey, number>;
  eyeStyle: RingEyeStyle;
  pendingEye: RingEyeStyle | null;
  swapT: number;
  blinkT: number;
  blinkAt: number;
  pendingDouble: boolean;
  look: { x: number; y: number };
  lookT: { x: number; y: number };
  lookAt: number;
  pointer: { x: number; y: number; atSec: number } | null;
  lastTapAtSec: number;
  happyUntilSec: number;
  shakeT: number;
  hopT: number;
  hiA: number;
  clock: number;
  progress: number;
  events: RingEvent[];
}

export const TAU = Math.PI * 2;
export const RING_ASK_GAP_ANGLE = -Math.PI / 4;
export const RING_TOUCH_LOOK_SEC = 2.5;
export const RING_DOUBLE_TAP_WINDOW_SEC = 0.35;
export const RING_DOUBLE_TAP_HAPPY_SEC = 1.5;

export function clamp(x: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, x));
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function angleDist(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return Math.abs(d);
}

export function glitchNoise(i: number, t: number): number {
  const v = Math.sin(Math.floor(i / 6) * 12.9898 + Math.floor(t * 12) * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function numericClone(spec: RingStateSpec): Record<RingNumericKey, number> {
  const out = {} as Record<RingNumericKey, number>;
  for (const k of NUMERIC_KEYS) out[k] = spec[k];
  return out;
}

export function createRingRuntime(initialState: RingState = "idle", progress = 0): RingRuntime {
  const spec = RING_STATES[initialState];
  return {
    target: initialState,
    cur: numericClone(spec),
    eyeStyle: spec.eye,
    pendingEye: null,
    swapT: 0,
    blinkT: -1,
    blinkAt: 2,
    pendingDouble: false,
    look: { x: 0, y: 0 },
    lookT: { x: 0, y: 0 },
    lookAt: 1,
    pointer: null,
    lastTapAtSec: -10,
    happyUntilSec: -1,
    shakeT: 0,
    hopT: 0,
    hiA: -Math.PI / 2,
    clock: 0,
    progress: clamp(progress, 0, 1),
    events: [],
  };
}

export function setRingRuntimeState(rt: RingRuntime, nextState: RingState, reducedMotion = false): void {
  const prev = rt.target;
  if (nextState !== prev) {
    if (nextState === "error" && !reducedMotion) rt.shakeT = 0.6;
    if (nextState === "listen" && (prev === "idle" || prev === "sleep" || prev === "muted")) {
      rt.events.push({ kind: "ping", t0: rt.clock });
    }
    if (nextState === "happy") {
      rt.events.push({ kind: "burst", t0: rt.clock });
      if (!reducedMotion) rt.hopT = 0.6;
    }
  }
  rt.target = nextState;
}

/** Snap runtime straight to `state` with zero interpolation lag (used for static frames & frozen tests). */
export function snapRingRuntime(rt: RingRuntime, state: RingState, tSec = 0, progress = 0): void {
  const spec = RING_STATES[state];
  rt.target = state;
  rt.cur = numericClone(spec);
  rt.eyeStyle = spec.eye;
  rt.pendingEye = null;
  rt.swapT = 0;
  rt.blinkT = -1;
  rt.look.x = 0;
  rt.look.y = 0;
  rt.lookT.x = 0;
  rt.lookT.y = 0;
  rt.shakeT = 0;
  rt.hopT = 0;
  rt.events = [];
  rt.clock = tSec;
  rt.hiA = -Math.PI / 2 + tSec * spec.hiSpeed * 2;
  rt.progress = clamp(progress, 0, 1);
}

/** Converts DOM pointer offset into ring radius coordinates matching `phone` center & scale. */
export function pointerToRingLocal(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number; dx: number; dy: number } {
  const Rpx = Math.max(1, Math.min(rect.width, rect.height * 0.6) * 0.34);
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height * 0.44);
  return { x: dx / Rpx, y: dy / Rpx, dx, dy };
}

export function onRingPointerMove(
  rt: RingRuntime,
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  nowSec: number,
): void {
  const p = pointerToRingLocal(clientX, clientY, rect);
  rt.pointer = { x: p.x, y: p.y, atSec: nowSec };
}

/**
 * Handles touch poke & double-tap in `idle` (DESIGN.md §9: looks 2.5 s, arc shudders at angle,
 * double-tap in `idle` plays `happy` for 1.5 s). Returns `true` when double-tap triggered `happy`.
 */
export function onRingPointerDown(
  rt: RingRuntime,
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  nowSec: number,
  reducedMotion = false,
): boolean {
  const p = pointerToRingLocal(clientX, clientY, rect);
  rt.pointer = { x: p.x, y: p.y, atSec: nowSec };
  rt.events.push({ kind: "poke", ang: Math.atan2(p.dy, p.dx), t0: rt.clock });
  if (rt.blinkT < 0) rt.blinkT = 0;
  let triggeredHappy = false;
  if (nowSec - rt.lastTapAtSec < RING_DOUBLE_TAP_WINDOW_SEC && (rt.target === "idle" || rt.target === "happy")) {
    rt.happyUntilSec = nowSec + RING_DOUBLE_TAP_HAPPY_SEC;
    setRingRuntimeState(rt, "happy", reducedMotion);
    triggeredHappy = true;
  }
  rt.lastTapAtSec = nowSec;
  return triggeredHappy;
}

export function effectiveRingState(
  propState: RingState,
  rt: RingRuntime,
  nowSec: number,
): RingState {
  if (propState === "idle" && rt.happyUntilSec > nowSec) return "happy";
  return propState;
}

export function stepRingRuntime(
  rt: RingRuntime,
  dtRaw: number,
  nowSec: number,
  propState: RingState,
  progress: number | undefined,
  reducedMotion: boolean,
  rand: () => number = Math.random,
): void {
  if (propState !== "idle") rt.happyUntilSec = -1;
  const desiredState = effectiveRingState(propState, rt, nowSec);
  if (desiredState !== rt.target) {
    setRingRuntimeState(rt, desiredState, reducedMotion);
  }
  if (typeof progress === "number" && Number.isFinite(progress)) {
    rt.progress = clamp(progress, 0, 1);
  }

  const dt = Math.min(0.05, Math.max(0, dtRaw)) * RING_CONFIG.speed;
  rt.clock += dt;
  const t = rt.clock;
  const tg = RING_STATES[rt.target];
  const k = 1 - Math.exp(-dt * 5);
  for (const key of NUMERIC_KEYS) {
    if (key === "hue") {
      const dh = ((tg.hue - rt.cur.hue + 540) % 360) - 180;
      rt.cur.hue = (rt.cur.hue + dh * k + 360) % 360;
    } else {
      rt.cur[key] += (tg[key] - rt.cur[key]) * k;
    }
  }

  rt.hiA += dt * rt.cur.hiSpeed * 2 * (reducedMotion ? 0.3 : 1);

  if (tg.eye !== rt.eyeStyle && !rt.pendingEye) {
    rt.pendingEye = tg.eye;
    rt.swapT = 0;
  }
  if (rt.pendingEye) {
    rt.swapT += dt;
    if (rt.swapT >= 0.13 && rt.eyeStyle !== rt.pendingEye) rt.eyeStyle = rt.pendingEye;
    if (rt.swapT >= 0.26) rt.pendingEye = null;
  }

  if (rt.blinkT >= 0) {
    rt.blinkT += dt;
    if (rt.blinkT > 0.15) {
      rt.blinkT = -1;
      if (rt.pendingDouble) {
        rt.pendingDouble = false;
        rt.blinkAt = t + 2.2 + rand() * 3.5;
      } else if (rand() < 0.22) {
        rt.pendingDouble = true;
        rt.blinkAt = t + 0.1;
      } else {
        rt.blinkAt = t + 2.2 + rand() * 3.5;
      }
    }
  } else if (
    (rt.target === "idle" || rt.target === "listen" || rt.target === "speak" || rt.target === "work") &&
    t > rt.blinkAt
  ) {
    rt.blinkT = 0;
  }

  const pActive = rt.pointer !== null && nowSec - rt.pointer.atSec < RING_TOUCH_LOOK_SEC;
  if (pActive && rt.pointer) {
    rt.lookT.x = clamp(rt.pointer.x, -1.2, 1.2) * 0.2;
    rt.lookT.y = clamp(rt.pointer.y, -1.2, 1.2) * 0.15;
  } else if (rt.target === "idle") {
    if (t > rt.lookAt) {
      if (rand() < 0.35) {
        rt.lookT.x = 0;
        rt.lookT.y = 0;
      } else {
        rt.lookT.x = (rand() - 0.5) * 0.34;
        rt.lookT.y = (rand() - 0.5) * 0.14;
      }
      rt.lookAt = t + 1.2 + rand() * 2.3;
    }
  } else {
    rt.lookT.x = 0;
    rt.lookT.y = 0;
  }
  const lk = 1 - Math.exp(-dt * 16);
  rt.look.x += (rt.lookT.x - rt.look.x) * lk;
  rt.look.y += (rt.lookT.y - rt.look.y) * lk;

  if (rt.shakeT > 0) rt.shakeT = Math.max(0, rt.shakeT - dt);
  if (rt.hopT > 0) rt.hopT = Math.max(0, rt.hopT - dt);
  rt.events = rt.events.filter((e) => t - e.t0 < 1.5);
}

export function computeEyeOpen(rt: RingRuntime): number {
  let o = 1;
  if (rt.blinkT >= 0) {
    const p = rt.blinkT / 0.15;
    o = Math.abs(1 - 2 * Math.min(1, p));
  }
  if (rt.pendingEye) {
    const p = rt.swapT / 0.26;
    o = Math.min(o, Math.abs(1 - 2 * Math.min(1, p)));
  }
  return Math.max(0.05, o);
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const ctxAny = ctx as CanvasRenderingContext2D & {
    roundRect?: (x: number, y: number, w: number, h: number, radii?: number) => void;
  };
  if (typeof ctxAny.roundRect === "function") {
    ctxAny.roundRect(x, y, w, h, r);
    return;
  }
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: RingEyeStyle,
  side: -1 | 1,
  open: number,
  col: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineCap = "round";
  if (style === "oval" || style === "ask") {
    let hh = h * open;
    if (style === "ask" && side < 0) {
      hh *= 0.45;
      ctx.rotate(-0.12);
    }
    hh = Math.max(hh, w * 0.24);
    ctx.beginPath();
    traceRoundedRect(ctx, -w / 2, -hh / 2, w, hh, Math.min(w, hh) / 2);
    ctx.fill();
  } else if (style === "half") {
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.2, w / 2, Math.max(1, h * open), 0, 0, Math.PI);
    ctx.fill();
  } else {
    ctx.lineWidth = Math.max(1, w * 0.3);
    ctx.beginPath();
    if (style === "sleep") ctx.arc(0, -w * 0.25, w * 0.5, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (style === "happy") ctx.arc(0, w * 0.35, w * 0.55, 1.15 * Math.PI, 1.85 * Math.PI);
    else if (style === "sad") {
      ctx.rotate(side * 0.32);
      ctx.moveTo(-w * 0.5, 0);
      ctx.lineTo(w * 0.5, 0);
    }
    ctx.globalAlpha *= Math.min(1, open * 1.6);
    ctx.stroke();
  }
  ctx.restore();
}

export interface RenderRingOptions {
  variant: RingVariant;
  width: number;
  height: number;
  dpr: number;
  level: number;
  reducedMotion?: boolean;
  /** Glow strength override (0 = off, 0.5 = soft, 1.2 = bright default). */
  glow?: number;
  /** Exact resting ring diameter in CSS px (used by `widget` variant without 0.96 scaling). */
  ringDiameterPx?: number;
  /** Optional center Y factor override for phone stage; defaults to 0.44 in `phone`, 0.5 in `mini`/`tray`. */
  fontFamily?: string;
}

/**
 * Pure Canvas 2D renderer of "Кольцо" matching `docs/assets/face-ring-reference.html`
 * (look "Кольцо", shape "Круг, от голоса — мягкий квадрат") and `DESIGN.md §9`.
 */
export function renderRingFrame(
  ctx: CanvasRenderingContext2D,
  rt: RingRuntime,
  opts: RenderRingOptions,
): void {
  const { variant, width: W, height: H, dpr, reducedMotion = false } = opts;
  if (W <= 0 || H <= 0) return;
  const big = variant === "phone";
  const tiny = variant === "tray";
  const widget = variant === "widget";
  const t = rt.clock;
  const lv = clamp(opts.level, 0, 1);
  const glow = clamp(opts.glow ?? RING_CONFIG.glow, 0, 2);
  const P = clamp(rt.progress, 0, 1);
  const cur = rt.cur;
  const font = opts.fontFamily ?? 'system-ui, -apple-system, "Segoe UI", sans-serif';

  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  if (tiny || widget) {
    ctx.clearRect(0, 0, W, H);
  } else {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
  }

  const R0 = big
    ? Math.min(W, H * 0.6) * 0.34 * RING_CONFIG.size
    : widget && opts.ringDiameterPx && opts.ringDiameterPx > 0
      ? opts.ringDiameterPx * 0.5 * dpr
      : Math.min(W, H) * (tiny ? 0.4 : widget ? 0.39 : 0.37);

  let cx = W / 2;
  let cy = big ? H * 0.44 : H / 2;
  const driftRate = reducedMotion ? 0.3 : 1;
  if (big) {
    cx += Math.sin(t * 0.05 * driftRate) * R0 * 0.08;
    cy += Math.cos(t * 0.037 * driftRate) * R0 * 0.06;
  }
  if (rt.shakeT > 0 && !reducedMotion) {
    cx += Math.sin(t * 70) * R0 * 0.05 * (rt.shakeT / 0.6);
  }
  if (rt.hopT > 0 && !reducedMotion) {
    cy -= Math.sin((1 - rt.hopT / 0.6) * Math.PI) * R0 * 0.08;
  }

  const R =
    R0 *
    (1 + cur.breathe * Math.sin(t * TAU * cur.hz)) *
    (1 + 0.012 * Math.sin(t * 0.13 * driftRate));

  const h = cur.hue;
  const s = cur.sat;
  const l = cur.lig;
  const A = cur.alpha;
  const glowCol = `hsl(${h},${s}%,${l}%)`;
  const coreCol = `hsl(${h},${Math.min(60, s)}%,${Math.min(94, l + 26)}%)`;

  if (!tiny && glow > 0.001) {
    const dg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.05);
    dg.addColorStop(0, `hsla(${h},${s}%,${l}%,${(cur.disc * A + lv * cur.react * 0.05) * glow})`);
    dg.addColorStop(0.8, `hsla(${h},${s}%,${l}%,${cur.disc * A * 0.5 * glow})`);
    dg.addColorStop(1, `hsla(${h},${s}%,${l}%,0)`);
    ctx.fillStyle = dg;
    ctx.fillRect(0, 0, W, H);

    const haloR = widget ? Math.min(R * 1.5, Math.min(W, H) * 0.49) : R * 1.6;
    const og = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, haloR);
    og.addColorStop(0, `hsla(${h},${s}%,${l}%,${0.1 * A * glow})`);
    og.addColorStop(1, `hsla(${h},${s}%,${l}%,0)`);
    ctx.fillStyle = og;
    ctx.fillRect(0, 0, W, H);
  }

  const widthScale = big
    ? 1
    : tiny
      ? 0.55
      : widget
        ? clamp((R0 / Math.max(1, dpr)) / 68, 0.72, 1)
        : 0.7;

  const lw = Math.max(
    1,
    RING_CONFIG.thick *
      dpr *
      cur.ringW *
      (1 + cur.pulse * lv * 0.6 + cur.sq * lv * 0.35) *
      widthScale,
  );

  const passes: readonly [number, number, string][] =
    glow <= 0.001
      ? [[1, 1, coreCol]]
      : tiny
        ? [
            [2.2, 0.25 * (glow / RING_CONFIG.glow), glowCol],
            [1, 1, coreCol],
          ]
        : [
            [6, 0.06 * glow, glowCol],
            [2.6, 0.22 * glow, glowCol],
            [1, 1, coreCol],
          ];

  ctx.lineCap = "butt";

  // Faint full track so the ring never disappears completely.
  ctx.strokeStyle = glowCol;
  ctx.globalAlpha = 0.08 * A;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.stroke();

  // Main segmented ring: N = 200 (phone), 120..160 (widget), 90 (44 px mini), 48 (24 px tray).
  const N = big ? 200 : tiny ? 48 : widget ? (R0 / Math.max(1, dpr) >= 55 ? 160 : 120) : 90;
  const px = new Float32Array(N + 1);
  const py = new Float32Array(N + 1);
  const al = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * TAU - Math.PI / 2;
    let r = R * (1 + cur.pulse * lv * 0.05);
    if (cur.sq > 0.01) {
      // "Круг, от голоса — мягкий квадрат": circle in silence, grows and runs a 4-lobe wave from voice.
      r *= 1 + cur.sq * lv * 0.12;
      r += cur.sq * R * 0.07 * lv * Math.sin(4 * th - t * 10);
    }
    if (cur.glitch > 0.01) {
      r += cur.glitch * R * 0.05 * (glitchNoise(i, t) - 0.5);
    }
    let a = 0.5 + 0.5 * Math.exp(-Math.pow(angleDist(th, rt.hiA), 2) / 0.35);
    a *= cur.full;
    if (cur.gap > 0.01) {
      a *= 1 - cur.gap * (1 - smoothstep(0.18, 0.5, angleDist(th, RING_ASK_GAP_ANGLE)));
    }
    if (cur.dash > 0.01) {
      const seg = Math.floor(((th + Math.PI / 2) / TAU) * 28);
      a *= 1 - cur.dash * (seg % 2);
    }
    if (cur.glitch > 0.01) {
      a *= 1 - cur.glitch * (glitchNoise(i + 3, t) > 0.62 ? 1 : 0);
    }
    if (cur.prog > 0.01) {
      const rel = (th + Math.PI / 2) / TAU;
      if (rel <= P) a = Math.max(a, cur.prog * (0.6 + 0.4 * smoothstep(P - 0.08, P, rel)));
      else a *= 1 - cur.prog * 0.88;
    }
    px[i] = cx + Math.cos(th) * r;
    py[i] = cy + Math.sin(th) * r;
    al[i] = clamp(a, 0, 1);
  }

  for (const [mul, pa, col] of passes) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw * mul;
    for (let i = 0; i < N; i++) {
      const a = ((al[i] ?? 0) + (al[i + 1] ?? 0)) / 2;
      if (a < 0.01) continue;
      ctx.globalAlpha = a * pa * A;
      ctx.beginPath();
      ctx.moveTo(px[i] ?? cx, py[i] ?? cy);
      ctx.lineTo(px[i + 1] ?? cx, py[i + 1] ?? cy);
      ctx.stroke();
    }
  }

  // Thinking: three chasing comets.
  if (cur.comets > 0.01) {
    const M = big ? 36 : 14;
    for (let k = 0; k < 3; k++) {
      const dir = k % 2 ? -1 : 1;
      const head = t * (1.7 + k * 0.55) * dir + k * 2.1;
      const L = 0.8 + 0.35 * k;
      for (const [mul, pa, col] of passes) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * mul * (k === 0 ? 1 : 0.8);
        for (let j = 0; j < M; j++) {
          const a1 = head - dir * (L * j) / M;
          const a2 = head - dir * (L * (j + 1)) / M;
          ctx.globalAlpha = Math.pow(1 - j / M, 1.6) * pa * A * cur.comets;
          ctx.beginPath();
          ctx.arc(cx, cy, R, Math.min(a1, a2), Math.max(a1, a2));
          ctx.stroke();
        }
      }
    }
  }

  // Work progress glowing tip.
  if (cur.prog > 0.01) {
    const th = -Math.PI / 2 + P * TAU;
    ctx.globalAlpha = cur.prog * A;
    ctx.fillStyle = coreCol;
    ctx.shadowColor = glowCol;
    ctx.shadowBlur = (big ? 14 : 4) * dpr * glow;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(th) * R, cy + Math.sin(th) * R, lw * 1.5, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // One-off expanding/shudder rings: wake ping, happy burst, finger poke.
  const drawEventArc = (rr: number, alpha: number, w: number, a0 = 0, a1 = TAU) => {
    if (alpha <= 0.005) return;
    for (const [mul, pa, col] of passes) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w * mul;
      ctx.globalAlpha = alpha * pa;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, a0, a1);
      ctx.stroke();
    }
  };
  for (const e of rt.events) {
    const age = t - e.t0;
    if (e.kind === "ping") {
      const p = age / 0.7;
      if (p >= 0 && p < 1) {
        drawEventArc(R * (1 + 0.35 * (1 - Math.pow(1 - p, 3))), (1 - p) * 0.8 * A, lw * (1.4 - p));
      }
    } else if (e.kind === "burst") {
      for (let k = 0; k < 3; k++) {
        const p = (age - k * 0.16) / 0.9;
        if (p >= 0 && p < 1) {
          drawEventArc(R * (1 + 0.5 * p), (1 - p) * 0.6 * A, lw * (1.2 - p * 0.8));
        }
      }
    } else if (e.kind === "poke") {
      const p = age / 0.6;
      if (p >= 0 && p < 1) {
        drawEventArc(
          R * (1 + 0.1 * Math.sin(p * Math.PI)),
          (1 - p) * A,
          lw * 1.3,
          e.ang - 0.45,
          e.ang + 0.45,
        );
      }
    }
  }

  // Signs: "?" in the ask gap (never in 24 px tray), "z" floating when sleeping (phone only).
  if (!tiny) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = coreCol;
    if (cur.gap > 0.05) {
      ctx.globalAlpha = cur.gap * A;
      ctx.font = `600 ${R * (big ? 0.3 : 0.42)}px ${font}`;
      ctx.fillText(
        "?",
        cx + Math.cos(RING_ASK_GAP_ANGLE) * R,
        cy + Math.sin(RING_ASK_GAP_ANGLE) * R + Math.sin(t * 3) * R * 0.03,
      );
    }
    if (rt.eyeStyle === "sleep" && big) {
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.25 + i / 3) % 1;
        ctx.globalAlpha = (Math.sin(ph * Math.PI) * 0.6 * A) / 0.4;
        ctx.font = `600 ${(11 + ph * 9) * dpr}px ${font}`;
        ctx.fillText("z", cx + R * (0.85 + ph * 0.3), cy - R * (0.85 + ph * 0.6));
      }
    }
  }

  // Eyes.
  const open = computeEyeOpen(rt);
  const k = RING_CONFIG.eye * (tiny ? 1.3 : big ? 1 : widget ? clamp(1.22 - (R0 / Math.max(1, dpr)) / 240, 1.0, 1.15) : 1.15);
  let gx = cur.gx + rt.look.x;
  let gy = cur.gy + rt.look.y;
  if (rt.target === "think") gx += Math.sin(t * 1.3) * 0.07;
  if (cur.prog > 0.01) {
    const th = -Math.PI / 2 + P * TAU;
    gx += Math.cos(th) * 0.14 * cur.prog;
    gy += Math.sin(th) * 0.11 * cur.prog;
  }
  if (rt.target === "speak") gy -= lv * 0.05;
  const grow = rt.target === "listen" ? 1 + lv * 0.06 : 1;
  const sp = R * 0.27 * RING_CONFIG.spacing * (tiny ? 1.05 : 1);
  const ew = cur.ew * R * k * grow;
  const eh = cur.eh * R * k * grow;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(cur.tilt);
  const ox = gx * R * 0.42;
  const oy = gy * R * 0.42 - R * 0.02;
  ctx.globalAlpha = rt.eyeStyle === "sleep" ? 0.6 : rt.eyeStyle === "half" ? 0.8 : 1;
  ctx.shadowColor = `hsla(${h},${s}%,${l}%,0.95)`;
  ctx.shadowBlur = (tiny ? 2 : big ? 16 : 5) * dpr * glow;
  const ecol = `hsl(${h},${Math.min(30, s)}%,${rt.eyeStyle === "sleep" ? 74 : 96}%)`;
  drawEye(ctx, -sp + ox, oy, ew, eh, rt.eyeStyle, -1, open, ecol);
  drawEye(ctx, sp + ox, oy, ew, eh, rt.eyeStyle, 1, open, ecol);
  ctx.restore();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

export function formatWorkCaption(caption: string | null | undefined, progress: number | undefined): string {
  const pct = `${Math.round(clamp(progress ?? 0, 0, 1) * 100)}%`;
  if (!caption) return pct;
  return caption.includes("{pct}") ? caption.replace("{pct}", pct.replace("%", "")) : `${caption} ${pct}`;
}
