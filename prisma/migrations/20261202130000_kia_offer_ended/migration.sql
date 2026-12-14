-- Kia Sportage L Hybrid: the November offer has ended.
--
-- 20261127140000_car_prices added promotional prices that applied only to
-- bookings fully paid by 30 Nov 2026. That date has passed, so the line goes and
-- the availability text is what it was before.
--
-- DATA ONLY: no table or column changes. Only while the row still holds the
-- offer text, so a later edit by an admin is left alone; on a database without
-- the car it does nothing.

UPDATE "Car" SET "availability" = 'Sold new in Pakistan by Lucky Motor Corporation (Kia) as the facelifted Sportage L in FWD and AWD HEV trims; bookings opened 31 July 2026, prices announced 18 Aug 2026. The older 1.6T FWD HEV and Alpha were discontinued.', "updatedAt" = NOW()
WHERE "id" = 'kia-sportage-l-hybrid' AND "availability" = 'Sold new in Pakistan by Lucky Motor Corporation (Kia) as the facelifted Sportage L in FWD and AWD HEV trims; bookings opened 31 July 2026, prices announced 18 Aug 2026. Promotional prices from 3 Nov 2026 (FWD PKR 11,499,000, AWD PKR 12,499,000, down from 12,199,000 and 13,299,000) apply only to bookings fully paid by 30 Nov 2026. The older 1.6T FWD HEV and Alpha were discontinued.';
