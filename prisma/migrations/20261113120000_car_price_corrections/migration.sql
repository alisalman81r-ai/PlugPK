-- Car price corrections, 13 November 2026 (site-wide accuracy check).
--
-- DATA ONLY: no table or column changes.
--
-- 1. BYD Sealion 7 (Advanced): stored as the rounded PKR 15,500,000; the price
--    Mega Motor Company announced at launch is PKR 15,490,000 ex-factory
--    (ProPakistani / PakWheels, January 2026). Filters and comparisons sort on
--    the stored figure, so it is now the exact one.
-- 2. JMEV EV3 Premium: stored as PKR 4,999,999 from launch reports; Capital Smart
--    Motors, the distributor, lists it at PKR 4,999,000
--    (https://capitalsmartmotors.pk/vehicles/jmev-ev3/, checked 13 Nov 2026).
--
-- Guarded: each row changes only if it still holds the old figure, so a price an
-- operator has since edited in the admin is left exactly as it is.

UPDATE "Car"
SET "priceMin" = 15490000, "priceMax" = 15490000, "priceDisplay" = 'PKR 1.549 Cr'
WHERE "slug" = 'byd-sealion-7-advanced' AND "priceMin" = 15500000 AND "priceMax" = 15500000;

UPDATE "Car"
SET "priceMax" = 4999000,
    "priceDisplay" = 'PKR 48.99–49.99 Lakh (launch price)',
    "notes" = replace("notes", '4,999,999', '4,999,000')
WHERE "slug" = 'jmev-ev3' AND "priceMax" = 4999999;
