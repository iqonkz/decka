/**
 * The oldest phone app this PC works fully with (T38.G): the version of the last released APK. It equals `PHONE_MIN` of
 * the agent (a test keeps them equal) and changes only when a new APK is released.
 */
export const PHONE_MIN = "0.74.0";

/** The numbers of `1.2.3` (also `v1.2.3-beta.1`); anything else -> `null`. */
function numbers(version: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/.exec(version.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/**
 * Whether the phone app is older than `welcome.agent.phoneMin` (PROTOCOL.md): only then is an update asked for; different
 * versions of the PC and the phone are normal. A version that is missing or cannot be read raises no warning.
 */
export function phoneTooOld(app: string | undefined, phoneMin: string | undefined): boolean {
  const a = app === undefined ? null : numbers(app);
  const min = phoneMin === undefined ? null : numbers(phoneMin);
  if (a === null || min === null) return false;
  const i = a.findIndex((n, index) => n !== min[index]);
  return i >= 0 && (a[i] as number) < (min[i] as number);
}
