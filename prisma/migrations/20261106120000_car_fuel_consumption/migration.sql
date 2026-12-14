-- Petrol consumption for self-charging hybrids, in litres per 100 km, as a
-- span. Additive and nullable: no existing row or query changes, and every car
-- stays null until a published figure is filled in.
ALTER TABLE "Car" ADD COLUMN "fuelConsumption" DOUBLE PRECISION;
ALTER TABLE "Car" ADD COLUMN "fuelConsumptionMax" DOUBLE PRECISION;
