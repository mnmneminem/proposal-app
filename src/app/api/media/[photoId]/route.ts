import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { photos } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse, requireUuid } from "@/lib/server/api";
import { getPrivateObject } from "@/lib/storage/s3";
import { enforceRateLimit } from "@/lib/server/rate-limit";

type RouteContext = { params: Promise<{ photoId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    await enforceRateLimit(_request, "private-media", 180, 60 * 1000);
    const { photoId } = await params;
    const photo = await db.query.photos.findFirst({ where: eq(photos.id, requireUuid(photoId)) });
    if (!photo) throw new ApiError(404, "Photo not found.");
    await requireActor(photo.sessionId);
    const object = await getPrivateObject(photo.storageKey);
    return new NextResponse(object.body, {
      headers: {
        "Content-Type": photo.mimeType,
        "Content-Length": String(object.body.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    return errorResponse(error);
  }
}
