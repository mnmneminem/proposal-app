import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function createToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  const secret = process.env.SESSION_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_TOKEN_SECRET must be configured with at least 32 characters.");
  }
  return createHash("sha256").update(secret).update("\0").update(token).digest("hex");
}

export function safeHashEquals(actual: string, expected: string): boolean {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function ownerCookieName(sessionId: string): string {
  return `oh_owner_${sessionId}`;
}

export function partnerCookieName(sessionId: string): string {
  return `oh_partner_${sessionId}`;
}
