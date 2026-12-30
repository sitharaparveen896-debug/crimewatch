-- Walk With Me: the newest encrypted state of a walk that is being shared. Rows expire.
CREATE TABLE "LiveWalk" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "ended" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiveWalk_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LiveWalk_expiresAt_idx" ON "LiveWalk"("expiresAt");

-- No policies: Supabase's public API sees nothing (see prisma/schema.prisma).
ALTER TABLE "LiveWalk" ENABLE ROW LEVEL SECURITY;
