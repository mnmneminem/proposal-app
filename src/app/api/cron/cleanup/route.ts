import { timingSafeEqual } from "node:crypto";
import { eq, lte, lt, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimits, sessions } from "@/lib/db/schema";
import { deletePrivatePrefix } from "@/lib/storage/s3";
import { errorResponse } from "@/lib/server/api";

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret) throw new Error("CRON_SECRET must be configured for scheduled cleanup.");
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export async function GET(request: Request) {
  try {
    if (!isAuthorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    const expired = await db.query.sessions.findMany({
      where: or(lte(sessions.expiresAt, new Date()), eq(sessions.status, "CANCELLED")),
      columns: { id: true },
      limit: 100
    });
    let deleted = 0;
    for (const session of expired) {
      await deletePrivatePrefix(`sessions/${session.id}/`);
      await db.delete(sessions).where(eq(sessions.id, session.id));
      deleted += 1;
    }
    await db.delete(rateLimits).where(lt(rateLimits.windowStartedAt, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)));
    return NextResponse.json({ expiredSessionsDeleted: deleted });
  } catch (error) {
    return errorResponse(error);
  }
}
