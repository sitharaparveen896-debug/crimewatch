-- Push notifications: one row per device that asked for them.
CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "lang" TEXT NOT NULL DEFAULT 'en',
    "sessionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX "PushSubscription_sessionId_idx" ON "PushSubscription"("sessionId");

ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- No policies: Supabase's public API sees nothing (see prisma/schema.prisma).
ALTER TABLE "PushSubscription" ENABLE ROW LEVEL SECURITY;

-- When an alert was sent to phones. Alerts that exist already count as sent.
ALTER TABLE "Alert" ADD COLUMN "pushedAt" TIMESTAMP(3);
UPDATE "Alert" SET "pushedAt" = CURRENT_TIMESTAMP;
