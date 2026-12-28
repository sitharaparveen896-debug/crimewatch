-- Optional profile picture. Private: only the account holder can load it.
CREATE TABLE "ProfilePicture" (
    "userId" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfilePicture_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "ProfilePicture" ADD CONSTRAINT "ProfilePicture_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- No policies: Supabase's public API sees nothing (see prisma/schema.prisma).
ALTER TABLE "ProfilePicture" ENABLE ROW LEVEL SECURITY;
