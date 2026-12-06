import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { participants, photos, photostrips, sessions } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse } from "@/lib/server/api";
import { assertTransition } from "@/lib/session-state";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    const actor = await requireActor(sessionId);
    let session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
    if (!session) throw new ApiError(404, "Session not found.");
    if (session.status === "CREATOR_COMPLETED") {
      assertTransition("CREATOR_COMPLETED", "WAITING_FOR_PARTNER");
      const [transitioned] = await db.update(sessions).set({ status: "WAITING_FOR_PARTNER" })
        .where(and(eq(sessions.id, sessionId), eq(sessions.status, "CREATOR_COMPLETED")))
        .returning({ status: sessions.status });
      if (transitioned) {
        session = { ...session, status: transitioned.status };
      } else {
        const current = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
        if (!current) throw new ApiError(404, "Session not found.");
        session = current;
      }
    }
    const people = await db.query.participants.findMany({
      where: eq(participants.sessionId, sessionId)
    });
    const images = await db.query.photos.findMany({
      where: eq(photos.sessionId, sessionId),
      orderBy: (table, { asc }) => [asc(table.poseNumber)]
    });
    const strip = await db.query.photostrips.findFirst({
      where: eq(photostrips.sessionId, sessionId)
    });
    const response = NextResponse.json({
      id: session.id,
      status: session.status,
      message: session.message,
      expiresAt: session.expiresAt,
      completedAt: session.completedAt,
      role: actor.role,
      participants: people.map(({ id, role, nickname, completedAt }) => ({
        id, role, nickname, completedAt,
        photoCount: images.filter((photo) => photo.participantId === id).length
      })),
      photos: images.map((photo) => ({ id: photo.id, poseNumber: photo.poseNumber, participantId: photo.participantId })),
      photostripId: strip?.id ?? null,
      photostripSettings: strip?.settings ?? {
        preset: "classic",
        colorMode: "monochrome",
        layout: "portrait",
        poseOrder: [1, 2, 3, 4],
        swapPositions: false
      }
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    await requireActor(sessionId);
    const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
    if (!session) throw new ApiError(404, "Session not found.");
    assertTransition(session.status, "CANCELLED");
    await db.update(sessions).set({ status: "CANCELLED" }).where(eq(sessions.id, sessionId));
    const { deletePrivatePrefix } = await import("@/lib/storage/s3");
    await deletePrivatePrefix(`sessions/${sessionId}/`);
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    const response = NextResponse.json({ deleted: true });
    response.cookies.delete(`oh_owner_${sessionId}`);
    response.cookies.delete(`oh_partner_${sessionId}`);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
