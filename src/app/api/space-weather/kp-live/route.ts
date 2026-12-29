import { NextResponse } from "next/server";
import { getLiveKp } from "@/lib/liveKp";

export async function GET() {
  try {
    const response = await fetch(
      "https://services.swpc.noaa.gov/json/planetary_k_index_1m.json",
      {
        headers: { "User-Agent": "AuroraAddict/1.0" },
        next: { revalidate: 60 },
      }
    );
    if (!response.ok) {
      throw new Error(`NOAA API error: ${response.status}`);
    }

    const data = await response.json();
    // kp is null when the feed is empty or stale; clients fall back to the 3-hour Kp.
    return NextResponse.json({ kp: Array.isArray(data) ? getLiveKp(data) : null });
  } catch (error) {
    console.error("Error fetching live Kp:", error);
    return NextResponse.json({ error: "Failed to fetch live Kp" }, { status: 502 });
  }
}
