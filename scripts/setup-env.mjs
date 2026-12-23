// Creates .env (read by the Prisma CLI) and .env.local (read by Next.js)
// from .env.example if they do not exist yet, generating a SESSION_SECRET.
// Safe to run repeatedly: existing files are never overwritten.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const example = readFileSync(".env.example", "utf8");

if (!existsSync(".env")) {
  writeFileSync(".env", '# Read by the Prisma CLI. Secrets live in .env.local.\nDATABASE_URL="file:./dev.db"\n');
  console.log("Created .env");
} else {
  console.log(".env already exists — left unchanged");
}

if (!existsSync(".env.local")) {
  const secret = randomBytes(48).toString("base64url");
  writeFileSync(".env.local", example.replace('SESSION_SECRET=""', `SESSION_SECRET="${secret}"`));
  console.log("Created .env.local with a generated SESSION_SECRET");
} else {
  console.log(".env.local already exists — left unchanged");
}
