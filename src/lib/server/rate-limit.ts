import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";
import { ApiError } from "./api";

export async function enforceRateLimit(request: Request, action: string, limit: number, windowMs: number) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = createHash("sha256").update(`${action}:${forwarded}`).digest("hex");
  const now = new Date();
  const threshold = new Date(now.getTime() - windowMs);
  const [row] = await db.insert(rateLimits).values({
    key,
    count: 1,
    windowStartedAt: now
  }).onConflictDoUpdate({
    target: rateLimits.key,
    set: {
      count: sql`CASE WHEN ${rateLimits.windowStartedAt} <= ${threshold} THEN 1 ELSE ${rateLimits.count} + 1 END`,
      windowStartedAt: sql`CASE WHEN ${rateLimits.windowStartedAt} <= ${threshold} THEN ${now} ELSE ${rateLimits.windowStartedAt} END`
    }
  }).returning({ count: rateLimits.count });

  if (row.count > limit) throw new ApiError(429, "Too many attempts. Please wait a moment and try again.");
}
