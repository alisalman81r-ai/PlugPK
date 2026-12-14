-- Live charger status, the booking workflow (check-in by QR or host,
-- charging, recorded sessions and invoices, automatic expiry and no-show
-- under a cancellation / grace / no-show policy, refund tracking), driver
-- fault reports, and move / extend requests at the team's own stations.
--
-- Builds on the business-portal migrations before it (arrivedAt, completedAt
-- and cancelledBy are theirs and reused). Additive: new nullable columns, new
-- tables and indexes; StationRequest.businessId becomes optional so a request
-- can belong to a station instead. No existing row is changed.

-- AlterTable
ALTER TABLE "Connector" ADD COLUMN     "liveStatus" TEXT,
ADD COLUMN     "liveStatusAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "HostSettings" ADD COLUMN     "confirmWithinMinutes" INTEGER,
ADD COLUMN     "freeCancelHours" INTEGER,
ADD COLUMN     "graceMinutes" INTEGER,
ADD COLUMN     "lateCancelKeepPct" INTEGER,
ADD COLUMN     "noShowKeepPct" INTEGER;

-- AlterTable
ALTER TABLE "ChargerBooking" ADD COLUMN     "amountCharged" INTEGER,
ADD COLUMN     "balancePaidVia" TEXT,
ADD COLUMN     "chargingStartedAt" TIMESTAMP(3),
ADD COLUMN     "checkInMethod" TEXT,
ADD COLUMN     "checkInToken" TEXT,
ADD COLUMN     "confirmBy" TIMESTAMP(3),
ADD COLUMN     "deliveredKwh" DOUBLE PRECISION,
ADD COLUMN     "invoiceNo" TEXT,
ADD COLUMN     "policy" TEXT,
ADD COLUMN     "refundDue" INTEGER,
ADD COLUMN     "refundReference" TEXT,
ADD COLUMN     "refundSentAt" TIMESTAMP(3),
ADD COLUMN     "sessionEnd" TEXT,
ADD COLUMN     "sessionStart" TEXT;

-- AlterTable
ALTER TABLE "StationBookingSettings" ADD COLUMN     "confirmWithinMinutes" INTEGER,
ADD COLUMN     "freeCancelHours" INTEGER,
ADD COLUMN     "graceMinutes" INTEGER,
ADD COLUMN     "lateCancelKeepPct" INTEGER,
ADD COLUMN     "noShowKeepPct" INTEGER;

-- AlterTable
ALTER TABLE "StationRequest" ADD COLUMN     "chargerId" TEXT,
ADD COLUMN     "extraMinutes" INTEGER,
ADD COLUMN     "stationId" TEXT,
ALTER COLUMN "businessId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "ChargerFaultReport" (
    "id" TEXT NOT NULL,
    "stationId" TEXT,
    "businessId" TEXT,
    "chargerId" TEXT NOT NULL,
    "chargerLabel" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "hostNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "ChargerFaultReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingPolicy" (
    "id" TEXT NOT NULL,
    "freeCancelHours" INTEGER NOT NULL,
    "lateCancelKeepPct" INTEGER NOT NULL,
    "graceMinutes" INTEGER NOT NULL,
    "noShowKeepPct" INTEGER NOT NULL,
    "confirmWithinMinutes" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "BookingPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChargerFaultReport_businessId_status_idx" ON "ChargerFaultReport"("businessId", "status");

-- CreateIndex
CREATE INDEX "ChargerFaultReport_stationId_status_idx" ON "ChargerFaultReport"("stationId", "status");

-- CreateIndex
CREATE INDEX "ChargerFaultReport_userId_createdAt_idx" ON "ChargerFaultReport"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ChargerFaultReport_status_createdAt_idx" ON "ChargerFaultReport"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChargerBooking_checkInToken_key" ON "ChargerBooking"("checkInToken");

-- CreateIndex
CREATE UNIQUE INDEX "ChargerBooking_invoiceNo_key" ON "ChargerBooking"("invoiceNo");

-- CreateIndex
CREATE INDEX "ChargerBooking_status_date_idx" ON "ChargerBooking"("status", "date");

-- CreateIndex
CREATE INDEX "StationRequest_stationId_status_createdAt_idx" ON "StationRequest"("stationId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "StationRequest" ADD CONSTRAINT "StationRequest_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChargerFaultReport" ADD CONSTRAINT "ChargerFaultReport_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChargerFaultReport" ADD CONSTRAINT "ChargerFaultReport_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChargerFaultReport" ADD CONSTRAINT "ChargerFaultReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

