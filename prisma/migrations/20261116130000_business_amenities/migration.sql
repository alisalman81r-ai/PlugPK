-- Owners (and operators with Station details) say what a driver finds at the
-- site: parking, washroom, prayer area, food and so on. A JSON array of the
-- same AmenityType values the Station table uses, so listings and stations
-- filter together on the map.
--
-- Additive: one column, defaulting to an empty list, which is what every
-- listing showed until now.

ALTER TABLE "Business" ADD COLUMN "amenities" TEXT NOT NULL DEFAULT '[]';
