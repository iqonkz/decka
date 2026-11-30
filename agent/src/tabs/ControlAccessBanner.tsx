import { useEffect, useState } from "react";
import { t } from "@decka/shared";
import { call } from "../ipc";
import Banner from "../ui/Banner";
import Button from "../ui/Button";

/** How often the window looks again whether the permission was given in System Settings. */
const RECHECK_MS = 3000;

/**
 * M39: on a Mac, keys and shortcuts of the buttons need the Accessibility permission. Until it is given the window says so
 * and opens the right page of System Settings; the banner goes away by itself once macOS allows it.
 */
export default function ControlAccessBanner() {
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    const look = () =>
      call("control_permission_missing")
        .then((m) => alive && setMissing(m))
        .catch(() => alive && setMissing(false));
    void look();
    const timer = window.setInterval(() => void look(), RECHECK_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!missing) return null;
  return (
    <Banner kind="warning">
      <span>{t("access.mac_needed")}</span>
      <Button variant="primary" onClick={() => void call("open_control_settings")}>
        {t("access.mac_open")}
      </Button>
    </Banner>
  );
}
