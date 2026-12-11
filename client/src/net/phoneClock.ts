import type { MediaInfo } from "@decka/shared";

/**
 * `positionAt` is a PC timestamp, but the phone counts the track on from it with its own clock, so the difference
 * between the two clocks showed up as the player running ahead of the PC. `skewMs` is PC time minus phone time.
 */
export function onPhoneClock<T extends MediaInfo | null | undefined>(media: T, skewMs: number): T {
  return media && ({ ...media, positionAt: media.positionAt - skewMs } as T);
}
