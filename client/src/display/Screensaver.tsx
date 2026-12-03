import { t } from "@decka/shared";
import { RingFace } from "@decka/ui";
import { useAppState } from "../store/store";

/**
 * Full-screen `#000` sleep screen showing the "Кольцо" face in `sleep` state with continuous slow drift
 * against OLED burn-in (`DESIGN.md §9`). First touch wakes the phone screen.
 */
export default function Screensaver() {
  const offline = useAppState((s) => s.conn === "offline");
  const errors = useAppState((s) => s.state?.statuses.filter((st) => st.state === "error").length ?? 0);
  const media = useAppState((s) => s.state?.media ?? null);

  const trackLine =
    media?.playing && media.title
      ? media.artist
        ? `${media.artist} — ${media.title}`
        : media.title
      : null;

  const caption = offline ? t("saver.offline") : trackLine ?? t("ring.state.sleep");

  return (
    <div className="saver" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <RingFace
        state="sleep"
        variant="phone"
        caption={caption}
        interactive
        aria-label={t("ring.state.sleep")}
      />
      {errors > 0 && <div className="saver-errors-dot" aria-hidden="true">● {errors}</div>}
    </div>
  );
}
