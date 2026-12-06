import "server-only";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { participants, sessions } from "@/lib/db/schema";
import { hashToken, safeHashEquals } from "@/lib/auth/tokens";
import { ApiError, requireUuid } from "./api";
import { assertTransition } from "@/lib/session-state";

export type Actor = {
  role: "creator" | "partner";
  participantId: string;
};

export async function requireActor(sessionId: string): Promise<Actor> {
  requireUuid(sessionId);
  const jar = await cookies();
  const session = await db.query.sessions.findFirst({
    where: eq(sessions.id, sessionId)
  });
  if (!session) throw new ApiError(404, "This photobooth session is no longer available.");
  if (session.status === "CANCELLED" || session.status === "EXPIRED") {
    throw new ApiError(410, "This photobooth session has expired or was deleted.");
  }
  if (session.expiresAt <= new Date()) {
    assertTransition(session.status, "EXPIRED");
    await db.update(sessions).set({ status: "EXPIRED" }).where(eq(sessions.id, sessionId));
    throw new ApiError(410, "This photobooth session has expired.");
  }

  const [ownerToken, partnerToken] = await Promise.all([
    Promise.resolve(jar.get(`oh_owner_${sessionId}`)?.value),
    Promise.resolve(jar.get(`oh_partner_${sessionId}`)?.value)
  ]);
  if (ownerToken && safeHashEquals(session.ownerTokenHash, hashToken(ownerToken))) {
    const participant = await db.query.participants.findFirst({
      where: and(eq(participants.sessionId, sessionId), eq(participants.role, "creator"))
    });
    if (participant) return { role: "creator", participantId: participant.id };
  }
  if (partnerToken) {
    const partner = await db.query.participants.findFirst({
      where: and(
        eq(participants.sessionId, sessionId),
        eq(participants.role, "partner"),
        eq(participants.accessTokenHash, hashToken(partnerToken))
      )
    });
    if (partner) return { role: "partner", participantId: partner.id };
  }
  throw new ApiError(401, "You do not have access to this private memory.");
}
