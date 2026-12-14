-- Sign in with a phone number as well as an email, with the same password.
--
-- Additive: one nullable column and its unique index. Accounts made before
-- this have no number until they add one in Settings; no existing row changes.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "phone" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
