-- Add affiliate booking URL columns for the additional platforms.
-- Additive, nullable columns — safe to apply to existing data.

-- NOTE: applied directly via the Supabase SQL Editor on 2026-12-06 (the direct
-- DB host is IPv6-only and unreachable from some environments). If you later run
-- `prisma migrate deploy`, run `prisma migrate resolve --applied
-- 20261206000000_add_more_affiliate_urls` first so Prisma records it as applied.
-- IF NOT EXISTS keeps it idempotent either way.

-- Accommodation (RoomType): Trip.com, Expedia, TripAdvisor
ALTER TABLE "RoomType"
  ADD COLUMN IF NOT EXISTS "tripComUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "expediaUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "tripAdvisorUrl" TEXT;

-- Activities (TourExperience): Klook, Trip.com
ALTER TABLE "TourExperience"
  ADD COLUMN IF NOT EXISTS "klookUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "tripComUrl" TEXT;
