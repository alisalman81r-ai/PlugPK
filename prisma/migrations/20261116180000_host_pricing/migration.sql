-- Pricing beyond one price per kWh: time-of-day prices, a minimum charge per
-- session, an overstay fee after a booking ends, and a price change scheduled
-- for a day. One row per partner listing, beside HostSettings, which keeps the
-- base price and the booking advance.
--
-- A booking now also records the minimum charge and overstay fee it was made
-- on, as it already did the price per kWh, so a later change never rewrites
-- what a driver agreed to.
--
-- Additive only: one new table and two nullable columns.

CREATE TABLE "HostPricing" (
    "businessId" TEXT NOT NULL,
    "minimumCharge" INTEGER NOT NULL DEFAULT 0,
    "idleFeePerMinute" INTEGER NOT NULL DEFAULT 0,
    "idleGraceMinutes" INTEGER NOT NULL DEFAULT 10,
    "timePrices" TEXT NOT NULL DEFAULT '[]',
    "nextPricePerKwh" INTEGER,
    "nextPriceFrom" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HostPricing_pkey" PRIMARY KEY ("businessId")
);
ALTER TABLE "HostPricing" ADD CONSTRAINT "HostPricing_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ChargerBooking" ADD COLUMN "minimumCharge" INTEGER;
ALTER TABLE "ChargerBooking" ADD COLUMN "idleFeePerMinute" INTEGER;
