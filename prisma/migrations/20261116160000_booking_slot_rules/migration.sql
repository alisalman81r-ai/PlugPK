-- Slot rules a host sets instead of the fixed ones every listing shared: a
-- buffer kept free after each booking, how many days ahead drivers can book,
-- how soon before a slot they can still book it, and the longest booking.
--
-- Additive: four columns on each settings table, defaulting to the values
-- that were hard-coded until now (no buffer, 14 days, no notice, 8 hours), so
-- every existing listing and station books exactly as before.

ALTER TABLE "HostSettings" ADD COLUMN "bufferMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "HostSettings" ADD COLUMN "daysAhead" INTEGER NOT NULL DEFAULT 14;
ALTER TABLE "HostSettings" ADD COLUMN "minNoticeMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "HostSettings" ADD COLUMN "maxBookingMinutes" INTEGER NOT NULL DEFAULT 480;

ALTER TABLE "StationBookingSettings" ADD COLUMN "bufferMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StationBookingSettings" ADD COLUMN "daysAhead" INTEGER NOT NULL DEFAULT 14;
ALTER TABLE "StationBookingSettings" ADD COLUMN "minNoticeMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StationBookingSettings" ADD COLUMN "maxBookingMinutes" INTEGER NOT NULL DEFAULT 480;
