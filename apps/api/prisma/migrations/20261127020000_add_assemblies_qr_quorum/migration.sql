-- CreateEnum
CREATE TYPE "AssemblyStatus" AS ENUM ('SCHEDULED', 'OPEN', 'CLOSED', 'CANCELLED');

-- CreateTable
CREATE TABLE "assemblies" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "status" "AssemblyStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "openedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "quorumPercentage" INTEGER NOT NULL DEFAULT 30,
    "qrRotationSeconds" INTEGER NOT NULL DEFAULT 30,
    "qrSecret" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assemblies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assembly_attendances" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "method" TEXT NOT NULL DEFAULT 'QR_HMAC',
    "qrSlot" INTEGER,

    CONSTRAINT "assembly_attendances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assemblies_organizationId_status_idx" ON "assemblies"("organizationId", "status");

-- CreateIndex
CREATE INDEX "assemblies_organizationId_scheduledAt_idx" ON "assemblies"("organizationId", "scheduledAt");

-- CreateIndex
CREATE INDEX "assembly_attendances_organizationId_assemblyId_idx" ON "assembly_attendances"("organizationId", "assemblyId");

-- CreateIndex
CREATE UNIQUE INDEX "assembly_attendances_assemblyId_membershipId_key" ON "assembly_attendances"("assemblyId", "membershipId");

-- AddForeignKey
ALTER TABLE "assemblies" ADD CONSTRAINT "assemblies_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assemblies" ADD CONSTRAINT "assemblies_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assembly_attendances" ADD CONSTRAINT "assembly_attendances_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assembly_attendances" ADD CONSTRAINT "assembly_attendances_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "assemblies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assembly_attendances" ADD CONSTRAINT "assembly_attendances_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

