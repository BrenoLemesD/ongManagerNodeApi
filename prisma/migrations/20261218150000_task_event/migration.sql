-- AlterTable
ALTER TABLE "KanbanTask" ADD COLUMN     "eventId" TEXT;

-- CreateIndex
CREATE INDEX "KanbanTask_eventId_idx" ON "KanbanTask"("eventId");

-- AddForeignKey
ALTER TABLE "KanbanTask" ADD CONSTRAINT "KanbanTask_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
