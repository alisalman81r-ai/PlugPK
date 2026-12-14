-- The "Verified by plugpk" badge, 20 November 2026.
--
-- ADDITIVE: three nullable or defaulted columns, no data changed. The badge
-- shows only when the team has switched Verified on in the admin AND checked
-- the station within the last six months (src/lib/station-verification.ts).
--
-- Station: isVerified already exists; verifiedAt and verifiedBy record when and
-- by whom it was last checked. A station ticked before this has no date, so it
-- reads "re-check due" in the admin and shows no badge until it is checked.
--
-- Business: approval only puts a listing on the map. Until now a listing was
-- counted as verified automatically once approved with an approved photo; that
-- is now just "live", and Verified is the team's own switch, as for stations.

-- AlterTable
ALTER TABLE "Station" ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedBy" TEXT;

-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "isVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedBy" TEXT;
