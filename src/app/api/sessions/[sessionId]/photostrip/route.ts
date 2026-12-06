import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { photostrips, sessions } from "@/lib/db/schema";
import { requireActor } from "@/lib/server/access";
import { ApiError, errorResponse, readFormData } from "@/lib/server/api";
import { putPrivateObject, getPrivateObject, deletePrivateObject } from "@/lib/storage/s3";
import sharp from "sharp";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { defaultPhotostripSettings, photostripSettingsSchema } from "@/lib/photostrip/settings";

type RouteContext = { params: Promise<{ sessionId: string }> };
const maxBytes = 3 * 1024 * 1024;

export async function POST(request: Request, { params }: RouteContext) {
  let uploadedKey: string | undefined;
  let registered = false;
  try {
    const { sessionId } = await params;
    await enforceRateLimit(request, "upload-strip", 10, 60 * 60 * 1000);
    await requireActor(sessionId);
    const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
    if (!session || session.status !== "COMPLETED") throw new ApiError(409, "The memory is not complete yet.");
    const form = await readFormData(request);
    const file = form.get("photostrip");
    if (!(file instanceof File) || file.size === 0 || file.size > maxBytes) {
      throw new ApiError(413, "A photostrip image smaller than 3 MB is required.");
    }
    if (!["image/png", "image/jpeg"].includes(file.type)) throw new ApiError(415, "Photostrips must be PNG or JPEG.");
    const buffer = Buffer.from(await file.arrayBuffer());
    let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
    try {
      metadata = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: "error" }).metadata();
    } catch {
      throw new ApiError(415, "The photostrip is not a readable image.");
    }
    const expectedFormat = file.type === "image/png" ? "png" : "jpeg";
    if (metadata.format !== expectedFormat || !metadata.width || !metadata.height
      || metadata.width > 6000 || metadata.height > 6000) {
      throw new ApiError(415, "The photostrip image content is invalid.");
    }
    const old = await db.query.photostrips.findFirst({ where: eq(photostrips.sessionId, sessionId) });
    const rawSettings = form.get("settings");
    let settings = old?.settings ?? defaultPhotostripSettings;
    if (rawSettings !== null) {
      if (typeof rawSettings !== "string") throw new ApiError(400, "Photostrip settings must be valid JSON.");
      let parsedSettings: unknown;
      try {
        parsedSettings = JSON.parse(rawSettings);
      } catch {
        throw new ApiError(400, "Photostrip settings must be valid JSON.");
      }
      const validatedSettings = photostripSettingsSchema.safeParse(parsedSettings);
      if (!validatedSettings.success) throw new ApiError(400, "Photostrip settings are invalid.");
      settings = validatedSettings.data;
    }
    uploadedKey = `sessions/${sessionId}/strip/${randomUUID()}`;
    await putPrivateObject(uploadedKey, buffer, file.type);
    await db.insert(photostrips).values({ sessionId, storageKey: uploadedKey, format: file.type, settings })
      .onConflictDoUpdate({
        target: photostrips.sessionId,
        set: { storageKey: uploadedKey, format: file.type, settings, createdAt: new Date() }
      });
    registered = true;
    if (old) await deletePrivateObject(old.storageKey);
    return NextResponse.json({ saved: true });
  } catch (error) {
    if (uploadedKey && !registered) {
      try { await deletePrivateObject(uploadedKey); }
      catch (cleanupError) { console.error("Could not clean up an unregistered strip", cleanupError); }
    }
    return errorResponse(error);
  }
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { sessionId } = await params;
    await requireActor(sessionId);
    const strip = await db.query.photostrips.findFirst({ where: eq(photostrips.sessionId, sessionId) });
    if (!strip) throw new ApiError(404, "The photostrip has not been generated on this device yet.");
    const object = await getPrivateObject(strip.storageKey);
    return new NextResponse(object.body, {
      headers: { "Content-Type": strip.format, "Cache-Control": "private, no-store" }
    });
  } catch (error) {
    return errorResponse(error);
  }
}
