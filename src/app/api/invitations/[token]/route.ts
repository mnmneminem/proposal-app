import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { hashToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { participants, photos, sessions } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse } from "@/lib/server/api";
import { enforceRateLimit } from "@/lib/server/rate-limit";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    await enforceRateLimit(request, "check-invitation", 30, 60 * 1000);
    const { token } = await params;
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) throw new ApiError(404, "Invitation not found.");
    const session = await db.query.sessions.findFirst({
      where: eq(sessions.inviteTokenHash, hashToken(token))
    });
    if (!session || session.expiresAt <= new Date() || session.status === "CANCELLED" || session.status === "EXPIRED") {
      throw new ApiError(410, "This invitation is no longer available.");
    }
    if (session.inviteConsumedAt) {
      const actor = await requireActor(session.id);
      if (actor.role !== "partner") throw new ApiError(401, "This invitation has already been used.");
      const partner = await db.query.participants.findFirst({
        where: and(eq(participants.id, actor.participantId), eq(participants.sessionId, session.id))
      });
      const creator = await db.query.participants.findFirst({
        where: and(eq(participants.sessionId, session.id), eq(participants.role, "creator"))
      });
      const creatorPhotos = creator ? await db.query.photos.findMany({
        where: eq(photos.participantId, creator.id)
      }) : [];
      return NextResponse.json({
        available: false,
        joined: true,
        sessionId: session.id,
        nickname: partner?.nickname,
        creator: creator?.nickname,
        message: session.message,
        photos: creatorPhotos.map(({ id, poseNumber }) => ({ id, poseNumber }))
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (session.inviteRevokedAt) throw new ApiError(410, "This invitation has been revoked.");
    if (session.status !== "CREATOR_COMPLETED" && session.status !== "WAITING_FOR_PARTNER") {
      throw new ApiError(409, "The creator has not submitted their photos yet.");
    }
    const creator = await db.query.participants.findFirst({
      where: and(eq(participants.sessionId, session.id), eq(participants.role, "creator"))
    });
    if (!creator) throw new ApiError(409, "The creator's photos are not ready yet.");
    const imageCount = await db.query.photos.findMany({
      where: eq(photos.participantId, creator.id),
      columns: { id: true }
    });
    if (imageCount.length !== 4) throw new ApiError(409, "The creator's photos are not ready yet.");
    return NextResponse.json({
      available: true,
      creator: creator.nickname,
      message: session.message
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
