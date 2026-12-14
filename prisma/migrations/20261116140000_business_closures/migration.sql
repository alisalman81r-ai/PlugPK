-- Times a charger listing is closed: shut now from the Availability page, or
-- a holiday, maintenance window or temporary closure planned ahead. A running
-- closure shows the listing as closed to drivers and blocks bookings over it.
--
-- Additive only: one new table.

CREATE TABLE "BusinessClosure" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "note" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessClosure_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BusinessClosure_businessId_startsAt_idx" ON "BusinessClosure"("businessId", "startsAt");
ALTER TABLE "BusinessClosure" ADD CONSTRAINT "BusinessClosure_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
