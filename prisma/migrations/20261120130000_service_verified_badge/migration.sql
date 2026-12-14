-- The "Verified service" badge, 20 November 2026.
--
-- Services get the same Verified switch as stations: the plugpk team checks a
-- provider, switches Verified on in the admin, and the badge shows for six
-- months (src/lib/station-verification.ts).
--
-- Two nullable columns record when and by whom it was last checked.
--
-- And every service starts unverified. Until now Verified was a bare tick
-- with no date and no rule behind it, so none of the existing ticks says when
-- or whether anybody checked; the team verifies each provider again through
-- the admin. (The researched providers' own "verified on their website"
-- level in EVService.profile is left as data, but no longer shown as a
-- Verified claim.)

-- AlterTable
ALTER TABLE "EVService" ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedBy" TEXT;

-- Every service unverified.
UPDATE "EVService" SET "isVerified" = false WHERE "isVerified" = true;
