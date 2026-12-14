-- A charger listing's opening hours by day of the week, in the same JSON shape
-- (OperatingHours) the Station table uses. Drivers see them on the listing,
-- and bookings on a given day follow that day's hours.
--
-- Additive: one nullable column. Null keeps today's behaviour — one daily
-- booking window from HostSettings, and "hours not given" on the listing.

ALTER TABLE "Business" ADD COLUMN "weeklyHours" TEXT;
