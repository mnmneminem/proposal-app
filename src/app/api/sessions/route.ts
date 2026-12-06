import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { participants, sessions } from "@/lib/db/schema";
import { createToken, hashToken, ownerCookieName } from "@/lib/auth/tokens";
import { createSessionSchema } from "@/lib/validation/session";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { errorResponse, readJson } from "@/lib/server/api";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, "create-session", 5, 60 * 60 * 1000);
    const input = createSessionSchema.parse(await readJson(request));
    const inviteToken = createToken();
    const ownerToken = createToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const [session] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(sessions).values({
        creatorName: input.nickname,
        message: input.message || null,
        inviteTokenHash: hashToken(inviteToken),
        ownerTokenHash: hashToken(ownerToken),
        expiresAt
      }).returning();
      await tx.insert(participants).values({
        sessionId: created.id,
        role: "creator",
        nickname: input.nickname
      });
      return [created];
    });

    const response = NextResponse.json({
      sessionId: session.id,
      inviteUrl: `${new URL(process.env.APP_URL ?? request.url).origin}/session/${inviteToken}`,
      status: session.status,
      expiresAt: session.expiresAt
    }, { status: 201 });
    response.cookies.set(ownerCookieName(session.id), ownerToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires: expiresAt
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
