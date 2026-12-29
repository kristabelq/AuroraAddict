export interface KpMinuteRecord {
  time_tag: string;
  estimated_kp: number | string | null;
}

const PEAK_WINDOW_MS = 60 * 60 * 1000;
const MAX_AGE_MS = 30 * 60 * 1000;

/**
 * NOAA time tags are UTC but carry no timezone suffix. Handles the separators
 * used by its feeds: "2026-12-29T05:45:00", "2026-12-29 05:45", "2026-12-29_05:45".
 */
export function parseNoaaUtc(timeTag: string): number {
  return Date.parse(timeTag.replace(/[ _]/, "T").replace(/Z$/, "") + "Z");
}

/**
 * Current Kp from NOAA's 1-minute estimate feed, or null if the feed is stale.
 *
 * The estimate restarts near 0 at every 3-hour boundary (00, 03, 06... UTC),
 * so the latest value alone drops out while activity is ongoing. Taking the
 * peak of the last hour bridges that reset.
 */
export function getLiveKp(
  records: KpMinuteRecord[],
  now: number = Date.now()
): number | null {
  const samples = records
    .map((r) => ({
      time: parseNoaaUtc(r.time_tag),
      kp: parseFloat(String(r.estimated_kp)),
    }))
    .filter((s) => !isNaN(s.time) && !isNaN(s.kp));
  if (samples.length === 0) return null;

  const latest = Math.max(...samples.map((s) => s.time));
  if (now - latest > MAX_AGE_MS) return null;

  return Math.max(
    ...samples.filter((s) => s.time >= latest - PEAK_WINDOW_MS).map((s) => s.kp)
  );
}
