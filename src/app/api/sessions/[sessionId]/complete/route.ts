import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { participants, photos, sessions } from "@/lib/db/schema";
import { assertTransition, hasFourPoses } from "@/lib/session-state";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse } from "@/lib/server/api";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    const actor = await requireActor(sessionId);
    const updated = await db.transaction(async (tx) => {
      const [session] = await tx.select().from(sessions)
        .where(eq(sessions.id, sessionId)).for("update");
      const [participant] = await tx.select().from(participants)
        .where(and(eq(participants.id, actor.participantId), eq(participants.sessionId, sessionId)))
        .for("update");
      if (!session || !participant) throw new ApiError(404, "Session not found.");
      if (participant.completedAt || session.status === "COMPLETED") {
        throw new ApiError(409, "This participant has already submitted their photos.");
      }
      const accepted = await tx.query.photos.findMany({
        where: eq(photos.participantId, participant.id)
      });
      if (!hasFourPoses(accepted.map((photo) => photo.poseNumber))) {
        throw new ApiError(409, "Take all four photos before submitting.");
      }
      const nextStatus = actor.role === "creator" ? "CREATOR_COMPLETED" : "PARTNER_COMPLETED";
      if (actor.role === "creator" && session.status !== "CREATED") {
        throw new ApiError(409, "The creator's photos are already submitted.");
      }
      if (actor.role === "partner" && session.status !== "PARTNER_IN_PROGRESS") {
        throw new ApiError(409, "The partner's photobooth is not in progress.");
      }
      const people = await tx.query.participants.findMany({
        where: eq(participants.sessionId, sessionId)
      });
      if (actor.role === "partner") {
        const creator = people.find((person) => person.role === "creator");
        if (people.length !== 2 || !creator?.completedAt) {
          throw new ApiError(409, "Both participants must finish their four photos before completing the memory.");
        }
      }
      assertTransition(session.status, nextStatus);
      const now = new Date();
      await tx.update(participants).set({ completedAt: now })
        .where(and(eq(participants.id, participant.id), eq(participants.sessionId, sessionId)));
      if (actor.role === "creator") {
        await tx.update(sessions).set({ status: "CREATOR_COMPLETED" })
          .where(and(eq(sessions.id, sessionId), eq(sessions.status, "CREATED")));
      } else {
        await tx.update(sessions).set({ status: "PARTNER_COMPLETED", completedAt: now })
          .where(and(eq(sessions.id, sessionId), eq(sessions.status, "PARTNER_IN_PROGRESS")));
        assertTransition("PARTNER_COMPLETED", "COMPLETED");
        await tx.update(sessions).set({ status: "COMPLETED" })
          .where(and(eq(sessions.id, sessionId), eq(sessions.status, "PARTNER_COMPLETED")));
      }
      return { status: actor.role === "creator" ? "CREATOR_COMPLETED" : "COMPLETED" };
    });
    return NextResponse.json(updated);
  } catch (error) {
    return errorResponse(error);
  }
}
