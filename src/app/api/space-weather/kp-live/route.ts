import { NextResponse } from "next/server";
import { getLiveKp } from "@/lib/liveKp";

export async function GET() {
  try {
    const response = await fetch(
      "https://services.swpc.noaa.gov/json/planetary_k_index_1m.json",
      {
        headers: { "User-Agent": "AuroraAddict/1.0" },
        // Not the fetch cache: it serves expired data to the first visitor after a quiet spell
        cache: "no-store",
        // Clients wait for this before showing Kp, so fail fast to the 3-hour value
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!response.ok) {
      throw new Error(`NOAA API error: ${response.status}`);
    }

    const data = await response.json();
    // kp is null when the feed is empty or stale; clients fall back to the 3-hour Kp.
    return NextResponse.json(
      { kp: Array.isArray(data) ? getLiveKp(data) : null },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } }
    );
  } catch (error) {
    console.error("Error fetching live Kp:", error);
    return NextResponse.json({ error: "Failed to fetch live Kp" }, { status: 502 });
  }
}
