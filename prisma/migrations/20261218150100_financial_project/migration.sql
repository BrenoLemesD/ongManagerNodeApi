-- AlterTable
ALTER TABLE "Financial" ADD COLUMN     "projectId" TEXT;

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "ongId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Project_ongId_name_key" ON "Project"("ongId", "name");

-- CreateIndex
CREATE INDEX "Financial_projectId_idx" ON "Financial"("projectId");

-- AddForeignKey
ALTER TABLE "Financial" ADD CONSTRAINT "Financial_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_ongId_fkey" FOREIGN KEY ("ongId") REFERENCES "Ong"("id") ON DELETE CASCADE ON UPDATE CASCADE;
