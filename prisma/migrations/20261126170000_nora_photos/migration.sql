-- Photographs for the Nora NEO and METRO, added 26 November 2026.
--
-- Uploaded through the admin portal, with a plugpk number plate fitted over the blank
-- plate (corners in scripts/car-plate-corners-uploads.json; record in
-- data/research/plugpk-plates-uploads.json). The files ship in public/images/cars.
--
-- DATA ONLY. Each row is set only while it still has no photograph, so a photo an
-- operator has since uploaded stays.

UPDATE "Car" SET "image" = '/images/cars/nora-neo.webp', "updatedAt" = NOW() WHERE "id" = 'nora-neo' AND "image" IS NULL;
UPDATE "Car" SET "image" = '/images/cars/nora-metro.webp', "updatedAt" = NOW() WHERE "id" = 'nora-metro' AND "image" IS NULL;
