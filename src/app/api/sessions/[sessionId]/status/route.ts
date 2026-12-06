import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { participants, sessions } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse } from "@/lib/server/api";
import { assertTransition } from "@/lib/session-state";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    await requireActor(sessionId);
    let session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
    if (!session) throw new ApiError(404, "Session not found.");
    if (session.status === "CREATOR_COMPLETED") {
      assertTransition("CREATOR_COMPLETED", "WAITING_FOR_PARTNER");
      await db.update(sessions).set({ status: "WAITING_FOR_PARTNER" })
        .where(eq(sessions.id, sessionId));
      session = { ...session, status: "WAITING_FOR_PARTNER" };
    }
    const people = await db.query.participants.findMany({
      where: eq(participants.sessionId, sessionId)
    });
    return NextResponse.json({
      status: session.status,
      partnerJoined: people.some((person) => person.role === "partner"),
      participants: people.map((person) => ({ role: person.role, nickname: person.nickname }))
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
