-- Running bookings day to day.
--
-- ChargerBooking gains what a host does after confirming: moving a booking
-- (rescheduledFrom), cancelling it themselves (cancelledBy), and following it
-- live — the car arrived (arrivedAt, status active), it left (completedAt,
-- status completed), or it never came (status no-show). Statuses are text, so
-- the new ones need no type change.
--
-- StationRequest holds what drivers ask a station: to move their booking, or
-- whether a charger is free at a time they have in mind.
--
-- Additive only: four nullable columns and one new table.

ALTER TABLE "ChargerBooking" ADD COLUMN "rescheduledFrom" TEXT;
ALTER TABLE "ChargerBooking" ADD COLUMN "cancelledBy" TEXT;
ALTER TABLE "ChargerBooking" ADD COLUMN "arrivedAt" TIMESTAMP(3);
ALTER TABLE "ChargerBooking" ADD COLUMN "completedAt" TIMESTAMP(3);

CREATE TABLE "StationRequest" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "kind" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "reply" TEXT,
    "answeredByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),

    CONSTRAINT "StationRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StationRequest_businessId_status_createdAt_idx" ON "StationRequest"("businessId", "status", "createdAt");
CREATE INDEX "StationRequest_userId_createdAt_idx" ON "StationRequest"("userId", "createdAt");
ALTER TABLE "StationRequest" ADD CONSTRAINT "StationRequest_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StationRequest" ADD CONSTRAINT "StationRequest_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StationRequest" ADD CONSTRAINT "StationRequest_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "ChargerBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
