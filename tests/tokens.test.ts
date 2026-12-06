import { afterEach, describe, expect, it } from "vitest";
import { createToken, hashToken, safeHashEquals } from "../src/lib/auth/tokens";

const originalSecret = process.env.SESSION_TOKEN_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.SESSION_TOKEN_SECRET;
  else process.env.SESSION_TOKEN_SECRET = originalSecret;
});

describe("private session tokens", () => {
  it("creates unguessable invitation tokens and stores a one-way hash", () => {
    process.env.SESSION_TOKEN_SECRET = "a".repeat(48);
    const first = createToken();
    const second = createToken();
    expect(first).toMatch(/^[A-Za-z0-9_-]{40,64}$/);
    expect(first).not.toBe(second);
    expect(hashToken(first)).not.toContain(first);
    expect(safeHashEquals(hashToken(first), hashToken(first))).toBe(true);
    expect(safeHashEquals(hashToken(first), hashToken(second))).toBe(false);
  });

  it("requires a configured high-entropy secret", () => {
    process.env.SESSION_TOKEN_SECRET = "short";
    expect(() => hashToken(createToken())).toThrow("at least 32 characters");
  });
});
