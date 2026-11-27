-- CreateEnum
CREATE TYPE "ElectionStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'OPEN', 'CLOSED', 'CANCELLED');

-- CreateTable
CREATE TABLE "elections" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "ElectionStatus" NOT NULL DEFAULT 'DRAFT',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "tallySha256" TEXT,
    "minutesObjectKey" TEXT,
    "minutesGeneratedAt" TIMESTAMP(3),
    "closeJobId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "elections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "election_options" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "electionId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "election_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_receipts" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "electionId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "receiptCode" TEXT NOT NULL,
    "castAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voting_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ballots" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "electionId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,

    CONSTRAINT "ballots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "elections_organizationId_status_idx" ON "elections"("organizationId", "status");

-- CreateIndex
CREATE INDEX "elections_organizationId_endsAt_idx" ON "elections"("organizationId", "endsAt");

-- CreateIndex
CREATE INDEX "election_options_electionId_idx" ON "election_options"("electionId");

-- CreateIndex
CREATE INDEX "election_options_organizationId_idx" ON "election_options"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "voting_receipts_receiptCode_key" ON "voting_receipts"("receiptCode");

-- CreateIndex
CREATE INDEX "voting_receipts_organizationId_electionId_idx" ON "voting_receipts"("organizationId", "electionId");

-- CreateIndex
CREATE UNIQUE INDEX "voting_receipts_electionId_membershipId_key" ON "voting_receipts"("electionId", "membershipId");

-- CreateIndex
CREATE INDEX "ballots_electionId_optionId_idx" ON "ballots"("electionId", "optionId");

-- CreateIndex
CREATE INDEX "ballots_organizationId_electionId_idx" ON "ballots"("organizationId", "electionId");

-- AddForeignKey
ALTER TABLE "elections" ADD CONSTRAINT "elections_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elections" ADD CONSTRAINT "elections_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_options" ADD CONSTRAINT "election_options_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_options" ADD CONSTRAINT "election_options_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_receipts" ADD CONSTRAINT "voting_receipts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_receipts" ADD CONSTRAINT "voting_receipts_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_receipts" ADD CONSTRAINT "voting_receipts_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "election_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

