import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { createToken, hashToken } from "@/lib/auth/tokens";
import { sessions } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse } from "@/lib/server/api";
import { enforceRateLimit } from "@/lib/server/rate-limit";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    await enforceRateLimit(request, "create-invitation", 10, 60 * 60 * 1000);
    const actor = await requireActor(sessionId);
    if (actor.role !== "creator") throw new ApiError(403, "Only the creator can make a new invitation.");
    const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
    if (!session || session.inviteConsumedAt || !["CREATOR_COMPLETED", "WAITING_FOR_PARTNER"].includes(session.status)) {
      throw new ApiError(409, "A new invitation cannot be made for this session.");
    }
    const token = createToken();
    const [updated] = await db.update(sessions).set({
      inviteTokenHash: hashToken(token),
      inviteRevokedAt: null
    })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.inviteConsumedAt))).returning({ id: sessions.id });
    if (!updated) throw new ApiError(409, "The invitation has already been used.");
    const origin = new URL(process.env.APP_URL ?? request.url).origin;
    return NextResponse.json({ inviteUrl: `${origin}/session/${token}` });
  } catch (error) {
    return errorResponse(error);
  }
}
