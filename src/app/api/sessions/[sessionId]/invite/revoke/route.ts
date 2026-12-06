import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse } from "@/lib/server/api";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    const actor = await requireActor(sessionId);
    if (actor.role !== "creator") throw new ApiError(403, "Only the creator can revoke this invitation.");
    const [updated] = await db.update(sessions).set({ inviteRevokedAt: new Date() })
      .where(and(
        eq(sessions.id, sessionId),
        isNull(sessions.inviteConsumedAt),
        isNull(sessions.inviteRevokedAt)
      )).returning({ id: sessions.id });
    if (!updated) throw new ApiError(409, "This invitation has already been used or revoked.");
    return NextResponse.json({ revoked: true });
  } catch (error) {
    return errorResponse(error);
  }
}
