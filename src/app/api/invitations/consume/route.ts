import { NextResponse } from "next/server";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { participants, sessions, photos } from "@/lib/db/schema";
import { createToken, hashToken, partnerCookieName } from "@/lib/auth/tokens";
import { joinSessionSchema } from "@/lib/validation/session";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { ApiError, errorResponse, readJson } from "@/lib/server/api";
import { assertTransition, canConsumeInvitation } from "@/lib/session-state";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, "consume-invitation", 8, 60 * 60 * 1000);
    const input = joinSessionSchema.parse(await readJson(request));
    const accessToken = createToken();
    const now = new Date();
    const result = await db.transaction(async (tx) => {
      const current = await tx.query.sessions.findFirst({
        where: and(
          eq(sessions.inviteTokenHash, hashToken(input.token)),
          isNull(sessions.inviteConsumedAt),
          isNull(sessions.inviteRevokedAt),
          gt(sessions.expiresAt, now),
          or(eq(sessions.status, "CREATOR_COMPLETED"), eq(sessions.status, "WAITING_FOR_PARTNER"))
        )
      });
      if (!current) throw new ApiError(410, "This invitation has already been used or has expired.");
      if (!canConsumeInvitation({
        status: current.status,
        consumed: Boolean(current.inviteConsumedAt),
        revoked: Boolean(current.inviteRevokedAt),
        expiresAt: current.expiresAt,
        now
      })) {
        throw new ApiError(410, "This invitation has already been used or has expired.");
      }
      const creator = await tx.query.participants.findFirst({
        where: and(eq(participants.sessionId, current.id), eq(participants.role, "creator"))
      });
      const creatorPhotos = creator ? await tx.query.photos.findMany({
        where: eq(photos.participantId, creator.id),
        orderBy: (table, { asc }) => [asc(table.poseNumber)]
      }) : [];
      if (!creator || creatorPhotos.length !== 4) {
        throw new ApiError(409, "The creator's photobooth is not ready yet.");
      }
      assertTransition(current.status, "PARTNER_IN_PROGRESS");
      const [session] = await tx.update(sessions).set({
        inviteConsumedAt: now,
        status: "PARTNER_IN_PROGRESS",
        partnerName: input.nickname
      }).where(and(
        eq(sessions.id, current.id),
        eq(sessions.inviteTokenHash, hashToken(input.token)),
        isNull(sessions.inviteConsumedAt),
        isNull(sessions.inviteRevokedAt),
        gt(sessions.expiresAt, now),
        or(eq(sessions.status, "CREATOR_COMPLETED"), eq(sessions.status, "WAITING_FOR_PARTNER"))
      )).returning();
      if (!session) throw new ApiError(410, "This invitation has already been used or has expired.");
      const [participant] = await tx.insert(participants).values({
        sessionId: session.id,
        role: "partner",
        nickname: input.nickname,
        accessTokenHash: hashToken(accessToken)
      }).returning();
      return { session, participant, creator, creatorPhotos };
    });

    const response = NextResponse.json({
      sessionId: result.session.id,
      nickname: result.participant.nickname,
      creator: result.creator.nickname,
      message: result.session.message,
      photos: result.creatorPhotos.map((photo) => ({ id: photo.id, poseNumber: photo.poseNumber }))
    });
    response.cookies.set(partnerCookieName(result.session.id), accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires: result.session.expiresAt
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
