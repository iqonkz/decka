import type { Platform } from "@decka/shared";

/** The system the window runs on: WebKit on a Mac says `Macintosh` in its user agent, WebView2 on Windows does not. */
export function platformOf(userAgent: string): Platform {
  return /Macintosh|Mac OS X/.test(userAgent) ? "macos" : "windows";
}

export const PLATFORM: Platform = platformOf(navigator.userAgent);
