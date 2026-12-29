import { calculateAuroraVerdict } from "@/lib/auroraVerdictSystem";
import { getLiveKp } from "@/lib/liveKp";

const at = (time: string, kp: number) => ({ time_tag: `2026-12-29T${time}:00`, estimated_kp: kp });
const utc = (time: string) => Date.parse(`2026-12-29T${time}:00Z`);

describe("getLiveKp", () => {
  it("bridges the reset at a 3-hour boundary", () => {
    const records = [at("05:45", 3.33), at("05:57", 3.67), at("06:09", 1.33)];
    expect(getLiveKp(records, utc("06:10"))).toBe(3.67);
  });

  it("ignores peaks older than an hour", () => {
    expect(getLiveKp([at("03:30", 6), at("05:00", 2)], utc("05:01"))).toBe(2);
  });

  it("returns null for stale or empty data", () => {
    expect(getLiveKp([at("05:00", 4)], utc("06:00"))).toBeNull();
    expect(getLiveKp([], utc("06:00"))).toBeNull();
  });
});

describe("calculateAuroraVerdict with hemispheric power", () => {
  const verdict = (kp: number, hemisphericPower?: number) =>
    calculateAuroraVerdict(kp, -4.8, 10.4, 442, 3, { hemisphericPower });

  it("does not report NO AURORA when power is high", () => {
    expect(verdict(2).strengthCategory).toBe("NO AURORA");
    const v = verdict(2, 68);
    expect(v.strengthCategory).toBe("MINOR AURORA");
    expect(v.intensityScore).toBe(30);
    expect(v.likelihood).toBe("Possible (30-50%)");
    expect(v.visibilityRange).not.toBe("No auroral activity");
  });

  it("starts at 50 GW", () => {
    expect(verdict(2, 49).strengthCategory).toBe("NO AURORA");
    expect(verdict(2, 50).strengthCategory).toBe("MINOR AURORA");
  });

  it("never lowers a stronger verdict", () => {
    expect(verdict(6, 68)).toEqual(verdict(6));
  });
});
