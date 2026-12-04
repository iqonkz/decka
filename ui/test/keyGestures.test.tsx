import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { KeyGestureController, DOUBLE_TAP_MS, GESTURE_HOLD_MS } from "../src/keyGesture";
import Key from "../src/Key";
import Button from "../src/Button";
import { DeckEnvContext, EMPTY_DATA } from "../src/deckEnv";

describe("M44 T44.1b Key gestures & corner indicator", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fires single tap immediately when doubleActionId is absent", () => {
    const pressed: string[] = [];
    const phases: string[] = [];
    const ctrl = new KeyGestureController(
      { actionId: "act-1", online: true },
      {
        onVisualPhase: (p) => phases.push(p),
        onPressAction: (id) => pressed.push(id),
        onTapWithoutAction: () => {},
      },
    );

    ctrl.pointerDown(10, 10);
    expect(phases.at(-1)).toBe("pressed");
    ctrl.pointerUp(12, 12);
    expect(pressed).toEqual(["act-1"]);
  });

  it("waits 280 ms for single tap when doubleActionId is present, and fires doubleActionId on second tap", () => {
    vi.useFakeTimers();
    const pressed: string[] = [];
    const ctrl = new KeyGestureController(
      { actionId: "single", doubleActionId: "double", online: true },
      {
        onVisualPhase: () => {},
        onPressAction: (id) => pressed.push(id),
        onTapWithoutAction: () => {},
      },
    );

    // First single tap waits 280 ms then executes primary action
    ctrl.pointerDown(10, 10);
    ctrl.pointerUp(10, 10);
    expect(pressed).toEqual([]);
    vi.advanceTimersByTime(DOUBLE_TAP_MS - 1);
    expect(pressed).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(pressed).toEqual(["single"]);

    // Double tap within 280 ms executes doubleActionId only once
    pressed.length = 0;
    ctrl.pointerDown(10, 10);
    ctrl.pointerUp(10, 10);
    vi.advanceTimersByTime(120);
    ctrl.pointerDown(10, 10);
    ctrl.pointerUp(10, 10);
    vi.advanceTimersByTime(DOUBLE_TAP_MS + 50);
    expect(pressed).toEqual(["double"]);
  });

  it("fires holdActionId after 500 ms with confirm/Medium feedback and ignores release", () => {
    vi.useFakeTimers();
    const pressed: string[] = [];
    const feedback: string[] = [];
    const phases: string[] = [];
    const ctrl = new KeyGestureController(
      { actionId: "single", holdActionId: "hold-act", online: true },
      {
        onVisualPhase: (p) => phases.push(p),
        onPressAction: (id) => pressed.push(id),
        onTapWithoutAction: () => {},
        onFeedback: (m) => feedback.push(m),
      },
    );

    ctrl.pointerDown(20, 20);
    expect(phases.at(-1)).toBe("holding");
    vi.advanceTimersByTime(GESTURE_HOLD_MS);
    expect(feedback).toEqual(["touch", "confirm"]);
    expect(pressed).toEqual(["hold-act"]);

    // Releasing after hold fired must not also trigger single tap
    ctrl.pointerUp(20, 20);
    expect(pressed).toEqual(["hold-act"]);
  });

  it("renders 4 px accent gesture dot on buttons with double or hold action", () => {
    const withDouble = renderToString(
      <DeckEnvContext.Provider value={{ ...EMPTY_DATA, online: true, onPress: () => Promise.resolve(), onPressError: () => {}, onNavigate: () => {}, onDismiss: () => {} }}>
        <Button item={{ id: "b1", kind: "button", x: 0, y: 0, w: 1, h: 1, actionId: "a1", doubleActionId: "a2", label: "Test" }} />
      </DeckEnvContext.Provider>,
    );
    expect(withDouble).toContain("key-gesture-dot");

    const withoutGesture = renderToString(<Key actionId="a1" label="Plain" />);
    expect(withoutGesture).not.toContain("key-gesture-dot");

    const withChevron = renderToString(<Key chevron holdActionId="a3" label="Nav" />);
    expect(withChevron).toContain("key-gesture-dot is-low");
  });
});
