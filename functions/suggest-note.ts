import { timingSafeEqual } from "node:crypto";
import OpenAI from "openai";
import { z } from "zod";

const requestSchema = z.object({}).strict();

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function authorized(request: Request, secret: string): boolean {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

const handler = {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

    const secret = process.env.OTHER_HALF_FUNCTION_SECRET;
    if (!secret) return json({ error: "Function authentication is not configured." }, 503);
    if (!authorized(request, secret)) return json({ error: "Unauthorized." }, 401);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "A valid JSON request is required." }, 400);
    }
    if (!requestSchema.safeParse(body).success) return json({ error: "Invalid request." }, 400);

    const apiKey = process.env.NEON_AI_GATEWAY_TOKEN;
    const baseURL = process.env.NEON_AI_GATEWAY_BASE_URL;
    if (!apiKey || !baseURL) return json({ error: "AI Gateway is not configured." }, 503);

    try {
      const client = new OpenAI({ apiKey, baseURL: `${baseURL}/v1` });
      const result = await client.chat.completions.create({
        model: "gpt-5-mini",
        messages: [
          {
            role: "system",
            content: "Write one warm, sincere note for a long-distance partner. Use at most 18 words. Return only the note, with no quotation marks."
          },
          { role: "user", content: "Suggest a fresh, affectionate note for a shared photobooth memory." }
        ],
        max_completion_tokens: 60,
      });
      const note = result.choices[0]?.message.content?.trim().replace(/^["“]|["”]$/g, "");
      if (!note || note.length > 180) return json({ error: "The note suggestion was empty or too long." }, 502);
      return json({ note });
    } catch (error) {
      if (error instanceof OpenAI.APIError) {
        if (error.status === 402 || error.status === 403) {
          return json({ error: "AI Gateway credits or model access are required.", code: "ai_credits_required" }, 503);
        }
        if (error.status === 429) return json({ error: "AI Gateway is temporarily rate-limited." }, 429);
        console.error("Neon AI note request failed", { status: error.status });
      } else {
        console.error("Neon AI note request failed");
      }
      return json({ error: "The note suggestion could not be generated." }, 502);
    }
  },
};

export default handler;
