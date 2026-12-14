-- Phone numbers are confirmed with a code sent on WhatsApp before they count.
--
-- `phone` keeps its unique index but now holds only confirmed numbers; a
-- number waiting for its code lives in `pendingPhone`, which is not unique, so
-- typing someone else's number can no longer block its real owner.
--
-- Numbers saved before this were never confirmed, so they move to
-- `pendingPhone`: those accounts sign in with their email (as before the phone
-- column existed) until they confirm the number from Settings.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "pendingPhone" TEXT,
ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);

-- Unconfirmed numbers stop being sign-in identifiers.
UPDATE "User" SET "pendingPhone" = "phone", "phone" = NULL WHERE "phone" IS NOT NULL;
