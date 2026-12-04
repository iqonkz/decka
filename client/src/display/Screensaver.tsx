import { t } from "@decka/shared";
import { formatWorkCaption, RingFace } from "@decka/ui";
import { useAppState } from "../store/store";

/**
 * Full-screen `#000` sleep screen showing the "Кольцо" face driven by `state.face` (defaulting to `sleep`
 * with slow anti-burn-in drift, `DESIGN.md §9`). First touch wakes the phone screen.
 */
export default function Screensaver() {
  const offline = useAppState((s) => s.conn === "offline");
  const errors = useAppState((s) => s.state?.statuses.filter((st) => st.state === "error").length ?? 0);
  const media = useAppState((s) => s.state?.media ?? null);
  const face = useAppState((s) => s.state?.face ?? null);

  const trackLine =
    media?.playing && media.title
      ? media.artist
        ? `${media.artist} — ${media.title}`
        : media.title
      : null;

  const faceState = offline ? "sleep" : (face?.state ?? "sleep");
  const stateLabel =
    faceState === "work"
      ? formatWorkCaption(t("ring.state.work"), face?.progress)
      : faceState === "idle"
        ? t("ring.state.sleep")
        : t(`ring.state.${faceState}`);
  // No "Sleeping" caption on the screensaver: the face alone shows the sleep state (T48.R).
  const caption = offline
    ? t("saver.offline")
    : face && face.state !== "sleep" && face.state !== "idle"
      ? stateLabel
      : trackLine;

  return (
    <div className="saver" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <RingFace
        state={faceState}
        variant="phone"
        level={face?.level ?? 0}
        progress={face?.progress ?? 0}
        caption={caption}
        interactive
        aria-label={stateLabel}
      />
      {errors > 0 && <div className="saver-errors-dot" aria-hidden="true">● {errors}</div>}
    </div>
  );
}
