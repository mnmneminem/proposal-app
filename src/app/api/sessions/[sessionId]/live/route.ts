import { createRealtime, rawSql } from "@neon/realtime/server";
import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse } from "@/lib/server/api";

type SessionLiveRow = {
  id: string;
  status: string;
  partner_id: string | null;
  partner_nickname: string | null;
  partner_photo_count: number;
};

type RouteContext = { params: Promise<{ sessionId: string }> };

function realtimeServer() {
  const secret = process.env.NEON_REALTIME_SECRET;
  const databaseUrl = process.env.DATABASE_URL;
  const database = databaseUrl ? decodeURIComponent(new URL(databaseUrl).pathname.slice(1)) : "";
  if (!secret || !database) throw new Error("Neon Realtime and DATABASE_URL must be configured.");
  return createRealtime({ secret, db: database });
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    await requireActor(sessionId);
    const url = process.env.NEON_REALTIME_URL;
    if (!url) throw new ApiError(503, "Neon Realtime is not configured.");

    const query = rawSql<SessionLiveRow>(
      `SELECT s.id, s.status, partner.id AS partner_id, partner.nickname AS partner_nickname,
        COUNT(photo.id)::int AS partner_photo_count
      FROM sessions s
      LEFT JOIN participants partner
        ON partner.session_id = s.id AND partner.role = 'partner'
      LEFT JOIN photos photo ON photo.participant_id = partner.id
      WHERE s.id = $1::uuid
      GROUP BY s.id, partner.id, partner.nickname`,
      [sessionId]
    );
    const sealedQuery = await realtimeServer().seal({ query });
    return NextResponse.json({ url, sealedQuery }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
