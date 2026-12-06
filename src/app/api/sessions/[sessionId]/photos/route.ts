import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { participants, photos, sessions } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse, readFormData } from "@/lib/server/api";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { validatePhotoUpload } from "@/lib/image/validate";
import { deletePrivateObject, putPrivateObject } from "@/lib/storage/s3";
import { photoPoseSchema } from "@/lib/validation/session";
import { canEditPhotos } from "@/lib/session-state";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  let uploadedKey: string | undefined;
  let registered = false;
  try {
    const { sessionId } = await params;
    await enforceRateLimit(request, "upload-photo", 30, 60 * 60 * 1000);
    const actor = await requireActor(sessionId);
    const form = await readFormData(request);
    const poseNumber = photoPoseSchema.parse(form.get("poseNumber"));
    const file = form.get("photo");
    if (!(file instanceof File)) throw new ApiError(400, "A photo file is required.");
    const image = await validatePhotoUpload(file);
    const storageKey = `sessions/${sessionId}/${actor.role}/${randomUUID()}`;
    uploadedKey = storageKey;
    await putPrivateObject(storageKey, image.buffer, image.mimeType);
    const { saved, existing } = await db.transaction(async (tx) => {
      const [session] = await tx.select().from(sessions)
        .where(eq(sessions.id, sessionId)).for("update");
      const [participant] = await tx.select().from(participants)
        .where(and(eq(participants.id, actor.participantId), eq(participants.sessionId, sessionId)))
        .for("update");
      if (!session || !participant) throw new ApiError(404, "Session not found.");
      if (!canEditPhotos(actor.role, session.status, Boolean(participant.completedAt))) {
        throw new ApiError(409, "Submitted photos cannot be changed.");
      }
      const previous = await tx.query.photos.findFirst({
        where: and(eq(photos.participantId, actor.participantId), eq(photos.poseNumber, poseNumber))
      });
      const [photo] = await tx.insert(photos).values({
        sessionId,
        participantId: actor.participantId,
        poseNumber,
        storageKey,
        mimeType: image.mimeType,
        width: image.width,
        height: image.height
      }).onConflictDoUpdate({
        target: [photos.participantId, photos.poseNumber],
        set: {
          storageKey,
          mimeType: image.mimeType,
          width: image.width,
          height: image.height,
          createdAt: new Date()
        }
      }).returning({ id: photos.id, poseNumber: photos.poseNumber });
      return { saved: photo, existing: previous };
    });
    registered = true;
    if (existing) await deletePrivateObject(existing.storageKey);
    return NextResponse.json(saved, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (uploadedKey && !registered) {
      try {
        await deletePrivateObject(uploadedKey);
      } catch (cleanupError) {
        console.error("Could not clean up an unregistered photo upload", cleanupError);
      }
    }
    return errorResponse(error);
  }
}
