import { functionBaseUrl } from "@neon/env";
import { NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/server/api";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, "ai-note", 5, 15 * 60 * 1000);
    const secret = process.env.OTHER_HALF_FUNCTION_SECRET;
    if (!secret) throw new Error("OTHER_HALF_FUNCTION_SECRET must be configured.");

    let response: Response;
    try {
      response = await fetch(`${functionBaseUrl("suggestnote")}/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        body: "{}",
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      console.error("Could not reach the Neon note function", error);
      throw new ApiError(502, "Note suggestions are temporarily unavailable.");
    }

    let result: { note?: unknown; error?: unknown; code?: unknown };
    try {
      result = await response.json() as typeof result;
    } catch {
      throw new ApiError(502, "Neon returned an invalid note suggestion.");
    }
    if (!response.ok) {
      if (result.code === "ai_credits_required") {
        throw new ApiError(503, "Add Neon AI Gateway credits to enable note suggestions.");
      }
      if (response.status === 429) throw new ApiError(429, "Note suggestions are temporarily rate-limited.");
      throw new ApiError(502, "The note suggestion could not be generated.");
    }
    if (typeof result.note !== "string" || !result.note.trim()) {
      throw new ApiError(502, "Neon returned an invalid note suggestion.");
    }
    return NextResponse.json({ note: result.note }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
