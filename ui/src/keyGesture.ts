export const TAP_SLOP_PX = 20;
export const CONFIRM_HOLD_MS = 600;
export const DOUBLE_TAP_MS = 280;
export const GESTURE_HOLD_MS = 500;

export type GestureVisualPhase = "idle" | "pressed" | "confirming" | "holding";

export interface GestureTimerApi {
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
}

export interface KeyGestureConfig {
  actionId?: string;
  doubleActionId?: string;
  holdActionId?: string;
  confirm?: boolean;
  online: boolean;
}

export interface KeyGestureCallbacks {
  onVisualPhase: (phase: GestureVisualPhase) => void;
  onPressAction: (actionId: string) => void;
  onTapWithoutAction: () => void;
  onFeedback?: (moment: "touch" | "confirm") => void;
}

/**
 * Pure button gesture controller (M44 T44.1b):
 * - Keys without `doubleActionId` fire single tap immediately on release.
 * - Keys with `doubleActionId` wait up to 280 ms for a second tap before firing single tap.
 * - Keys with `holdActionId` (and `!confirm`) trigger after 500 ms with `"confirm"` (`impact Medium`) haptic.
 * - Keys with `confirm` keep the 600 ms confirmation hold and forbid `holdActionId`.
 */
export class KeyGestureController {
  private start: { x: number; y: number } | null = null;
  private holdTimer: number | null = null;
  private doubleTimer: number | null = null;
  private secondTap = false;

  constructor(
    private config: KeyGestureConfig,
    private readonly cb: KeyGestureCallbacks,
    private readonly timers: GestureTimerApi = {
      setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown as number,
      clearTimeout: (id) => globalThis.clearTimeout(id),
    },
  ) {}

  update(config: KeyGestureConfig): void {
    this.config = config;
  }

  private clearHold(): void {
    if (this.holdTimer !== null) {
      this.timers.clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
  }

  private clearDouble(): void {
    if (this.doubleTimer !== null) {
      this.timers.clearTimeout(this.doubleTimer);
      this.doubleTimer = null;
    }
  }

  pointerDown(x: number, y: number): void {
    const { actionId, confirm, holdActionId, online } = this.config;
    if (actionId !== undefined && !online) return;
    this.start = { x, y };
    if (this.doubleTimer !== null) {
      this.clearDouble();
      this.secondTap = true;
    } else {
      this.secondTap = false;
    }
    this.cb.onFeedback?.("touch");

    if (actionId !== undefined && confirm) {
      this.cb.onVisualPhase("confirming");
      this.holdTimer = this.timers.setTimeout(() => {
        this.holdTimer = null;
        this.start = null;
        this.secondTap = false;
        this.cb.onFeedback?.("confirm");
        this.cb.onPressAction(actionId);
      }, CONFIRM_HOLD_MS);
    } else if (!confirm && holdActionId !== undefined) {
      this.cb.onVisualPhase("holding");
      this.holdTimer = this.timers.setTimeout(() => {
        this.holdTimer = null;
        this.start = null;
        this.secondTap = false;
        this.cb.onFeedback?.("confirm");
        if (this.config.online) this.cb.onPressAction(holdActionId);
        else this.cb.onVisualPhase("idle");
      }, GESTURE_HOLD_MS);
    } else {
      this.cb.onVisualPhase("pressed");
    }
  }

  pointerMove(x: number, y: number): void {
    const s = this.start;
    if (s && Math.hypot(x - s.x, y - s.y) > TAP_SLOP_PX) this.cancel();
  }

  cancel(): void {
    this.clearHold();
    this.start = null;
    this.secondTap = false;
    this.cb.onVisualPhase("idle");
  }

  pointerUp(x: number, y: number): void {
    const s = this.start;
    if (!s) {
      this.cb.onVisualPhase("idle");
      return;
    }
    const moved = Math.hypot(x - s.x, y - s.y) > TAP_SLOP_PX;
    this.clearHold();
    this.start = null;
    const wasSecond = this.secondTap;
    this.secondTap = false;

    const { actionId, doubleActionId, confirm, online } = this.config;
    if (moved || confirm) {
      this.cb.onVisualPhase("idle");
      return;
    }
    if (wasSecond && doubleActionId !== undefined) {
      if (online) this.cb.onPressAction(doubleActionId);
      else this.cb.onVisualPhase("idle");
      return;
    }

    const fireSingle = () => {
      if (actionId !== undefined) {
        if (online) this.cb.onPressAction(actionId);
        else this.cb.onVisualPhase("idle");
      } else {
        this.cb.onVisualPhase("idle");
        this.cb.onTapWithoutAction();
      }
    };

    if (doubleActionId !== undefined) {
      this.cb.onVisualPhase("idle");
      this.clearDouble();
      this.doubleTimer = this.timers.setTimeout(() => {
        this.doubleTimer = null;
        fireSingle();
      }, DOUBLE_TAP_MS);
      return;
    }
    fireSingle();
  }

  dispose(): void {
    this.clearHold();
    this.clearDouble();
  }
}
