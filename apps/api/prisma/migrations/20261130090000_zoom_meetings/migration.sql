-- Встречи из Zoom (владелец 30.11.2026)
CREATE TYPE "ZoomSyncStatus" AS ENUM ('WAITING_FOR_CONTENT', 'SYNCED', 'FAILED');

ALTER TABLE "Meeting" ADD COLUMN "zoomMeetingUuid" TEXT;
CREATE UNIQUE INDEX "Meeting_zoomMeetingUuid_key" ON "Meeting"("zoomMeetingUuid");

CREATE TABLE "ZoomConnection" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientSecretEncrypted" TEXT NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    CONSTRAINT "ZoomConnection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ZoomConnection_employeeId_key" ON "ZoomConnection"("employeeId");
ALTER TABLE "ZoomConnection" ADD CONSTRAINT "ZoomConnection_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ZoomSyncItem" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "meetingUuid" TEXT NOT NULL,
    "meetingStartAt" TIMESTAMP(3) NOT NULL,
    "status" "ZoomSyncStatus" NOT NULL,
    "summaryHash" TEXT,
    "summaryModifiedAt" TEXT,
    "transcriptSyncedAt" TIMESTAMP(3),
    "transcriptHash" TEXT,
    "errorMessage" TEXT,
    "lastAttemptAt" TIMESTAMP(3),
    "meetingId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ZoomSyncItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ZoomSyncItem_meetingUuid_key" ON "ZoomSyncItem"("meetingUuid");
CREATE UNIQUE INDEX "ZoomSyncItem_meetingId_key" ON "ZoomSyncItem"("meetingId");
CREATE INDEX "ZoomSyncItem_employeeId_idx" ON "ZoomSyncItem"("employeeId");
ALTER TABLE "ZoomSyncItem" ADD CONSTRAINT "ZoomSyncItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE SET NULL ON UPDATE CASCADE;
