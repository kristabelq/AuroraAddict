-- Add affiliate booking URL columns for the additional platforms.
-- Additive, nullable columns — safe to apply to existing data.

-- Accommodation (RoomType): Trip.com, Expedia, TripAdvisor
ALTER TABLE "RoomType"
  ADD COLUMN "tripComUrl" TEXT,
  ADD COLUMN "expediaUrl" TEXT,
  ADD COLUMN "tripAdvisorUrl" TEXT;

-- Activities (TourExperience): Klook, Trip.com
ALTER TABLE "TourExperience"
  ADD COLUMN "klookUrl" TEXT,
  ADD COLUMN "tripComUrl" TEXT;
