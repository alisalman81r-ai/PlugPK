-- Published energy and fuel consumption for cars that had none, so "What it
-- costs to run" can be shown on them.
--
-- DATA ONLY. Every figure was read from the manufacturer's or distributor's own
-- material, official type-approval data or US EPA data; the figure, its test
-- standard and the URL it came from are in data/consumption-sources.json.
-- Figures for a different battery, power or model generation were not used.
--
-- Fills an empty column only (IS NULL): a value an operator has entered since
-- is left as it is. On a fresh database the table is still empty here and the
-- figures arrive with data/db-export/ instead.

UPDATE "Car" SET "consumption" = 21.8, "consumptionMax" = NULL WHERE "slug" = 'bmw-ix' AND "consumption" IS NULL;
UPDATE "Car" SET "consumption" = 19.1, "consumptionMax" = NULL WHERE "slug" = 'mg-cyberster-gt-dual' AND "consumption" IS NULL;
UPDATE "Car" SET "consumption" = 19, "consumptionMax" = 22.5 WHERE "slug" = 'byd-sealion-6' AND "consumption" IS NULL;
UPDATE "Car" SET "consumption" = 21.3, "consumptionMax" = NULL WHERE "slug" = 'byd-shark-6' AND "consumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 5.4, "fuelConsumptionMax" = NULL WHERE "slug" = 'chery-tiggo-cross-hev' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 8.4, "fuelConsumptionMax" = NULL WHERE "slug" = 'gwm-tank-300-hev' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 8.5, "fuelConsumptionMax" = NULL WHERE "slug" = 'gwm-tank-500-hev' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 5.2, "fuelConsumptionMax" = 5.8 WHERE "slug" = 'haval-h6-hev' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 5.4, "fuelConsumptionMax" = NULL WHERE "slug" = 'honda-hr-v-ehev' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 4.4, "fuelConsumptionMax" = NULL WHERE "slug" = 'hyundai-elantra-hybrid' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 8.1, "fuelConsumptionMax" = NULL WHERE "slug" = 'hyundai-palisade-hybrid' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 6.4, "fuelConsumptionMax" = 7.6 WHERE "slug" = 'hyundai-santa-fe-hybrid' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 6.7, "fuelConsumptionMax" = NULL WHERE "slug" = 'hyundai-tucson-hybrid' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 5.3, "fuelConsumptionMax" = NULL WHERE "slug" = 'jaecoo-j5-shs' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 6.5, "fuelConsumptionMax" = 6.9 WHERE "slug" = 'kia-sorento-hev' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 5.5, "fuelConsumptionMax" = 6.2 WHERE "slug" = 'kia-sportage-l-hybrid' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 5.5, "fuelConsumptionMax" = NULL WHERE "slug" = 'mg-hs-hev' AND "fuelConsumption" IS NULL;
UPDATE "Car" SET "fuelConsumption" = 4.2, "fuelConsumptionMax" = NULL WHERE "slug" = 'toyota-corolla-cross-hev' AND "fuelConsumption" IS NULL;
