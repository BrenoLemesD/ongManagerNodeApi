-- AlterTable
ALTER TABLE "OngRolePermission" ADD COLUMN     "donations" TEXT NOT NULL DEFAULT 'none';

-- CreateTable
CREATE TABLE "Donor" (
    "id" TEXT NOT NULL,
    "ongId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'pf',
    "document" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "anonymizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Donor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Donation" (
    "id" TEXT NOT NULL,
    "ongId" TEXT NOT NULL,
    "donorId" TEXT,
    "amount" DECIMAL(10,2) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'manual',
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "financialId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Donation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Donor_ongId_name_idx" ON "Donor"("ongId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Donor_ongId_document_key" ON "Donor"("ongId", "document");

-- CreateIndex
CREATE UNIQUE INDEX "Donation_financialId_key" ON "Donation"("financialId");

-- CreateIndex
CREATE INDEX "Donation_ongId_date_idx" ON "Donation"("ongId", "date");

-- CreateIndex
CREATE INDEX "Donation_ongId_status_idx" ON "Donation"("ongId", "status");

-- CreateIndex
CREATE INDEX "Donation_donorId_idx" ON "Donation"("donorId");

-- AddForeignKey
ALTER TABLE "Donor" ADD CONSTRAINT "Donor_ongId_fkey" FOREIGN KEY ("ongId") REFERENCES "Ong"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Donation" ADD CONSTRAINT "Donation_ongId_fkey" FOREIGN KEY ("ongId") REFERENCES "Ong"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Donation" ADD CONSTRAINT "Donation_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "Donor"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Donation" ADD CONSTRAINT "Donation_financialId_fkey" FOREIGN KEY ("financialId") REFERENCES "Financial"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Donation" ADD CONSTRAINT "Donation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "UserOng"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Donation" ADD CONSTRAINT "Donation_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "UserOng"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Organizações que já tinham configurado o gestor financeiro: ele passa a gerenciar doações,
-- igual ao padrão de quem nunca configurou.
UPDATE "OngRolePermission" SET "donations" = 'manage' WHERE "role" = 'finance_manager';
