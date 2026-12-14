-- Owners can run their charger listings with a team. An owner invites an
-- operator by email, chooses which of their listings the operator works on
-- and what they may do there; the operator accepts with their own account.
-- Every change made in the portal, by owner or operator, is recorded in
-- BusinessActivity for the owner to see.
--
-- Additive only: three new tables. No existing row or column changes, and an
-- owner with no team works exactly as before.

CREATE TABLE "BusinessTeamMember" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'invited',
    "permissions" TEXT NOT NULL DEFAULT '[]',
    "allListings" BOOLEAN NOT NULL DEFAULT false,
    "inviteHash" TEXT,
    "inviteSentAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessTeamMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BusinessTeamMember_inviteHash_key" ON "BusinessTeamMember"("inviteHash");
CREATE INDEX "BusinessTeamMember_ownerId_idx" ON "BusinessTeamMember"("ownerId");
CREATE INDEX "BusinessTeamMember_userId_idx" ON "BusinessTeamMember"("userId");
CREATE INDEX "BusinessTeamMember_email_idx" ON "BusinessTeamMember"("email");
ALTER TABLE "BusinessTeamMember" ADD CONSTRAINT "BusinessTeamMember_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BusinessTeamMember" ADD CONSTRAINT "BusinessTeamMember_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "BusinessTeamListing" (
    "memberId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,

    CONSTRAINT "BusinessTeamListing_pkey" PRIMARY KEY ("memberId","businessId")
);
CREATE INDEX "BusinessTeamListing_businessId_idx" ON "BusinessTeamListing"("businessId");
ALTER TABLE "BusinessTeamListing" ADD CONSTRAINT "BusinessTeamListing_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "BusinessTeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BusinessTeamListing" ADD CONSTRAINT "BusinessTeamListing_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BusinessActivity" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessActivity_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BusinessActivity_businessId_createdAt_idx" ON "BusinessActivity"("businessId", "createdAt");
ALTER TABLE "BusinessActivity" ADD CONSTRAINT "BusinessActivity_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
