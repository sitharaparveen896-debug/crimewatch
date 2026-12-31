-- SOS alerts to staff, trusted contacts among the accounts, and an optional phone number.
ALTER TABLE "User" ADD COLUMN "phone" TEXT;

CREATE TABLE "TrustedContact" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrustedContact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SosAlert" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "accuracy" INTEGER,
    "locatedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "handledById" TEXT,
    "notifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SosAlert_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WalkNotice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fromName" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalkNotice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TrustedContact_ownerId_label_key" ON "TrustedContact"("ownerId", "label");
CREATE INDEX "TrustedContact_contactId_idx" ON "TrustedContact"("contactId");
CREATE INDEX "SosAlert_status_createdAt_idx" ON "SosAlert"("status", "createdAt");
CREATE INDEX "SosAlert_userId_idx" ON "SosAlert"("userId");
CREATE INDEX "WalkNotice_userId_idx" ON "WalkNotice"("userId");
CREATE INDEX "WalkNotice_expiresAt_idx" ON "WalkNotice"("expiresAt");

ALTER TABLE "TrustedContact" ADD CONSTRAINT "TrustedContact_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TrustedContact" ADD CONSTRAINT "TrustedContact_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SosAlert" ADD CONSTRAINT "SosAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SosAlert" ADD CONSTRAINT "SosAlert_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WalkNotice" ADD CONSTRAINT "WalkNotice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- No policies: Supabase's public API sees nothing (see prisma/schema.prisma).
ALTER TABLE "TrustedContact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SosAlert" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WalkNotice" ENABLE ROW LEVEL SECURITY;