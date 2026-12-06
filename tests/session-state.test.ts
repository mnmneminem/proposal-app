import { describe, expect, it } from "vitest";
import {
  assertTransition,
  canConsumeInvitation,
  canEditPhotos,
  canTransition,
  hasFourPoses
} from "../src/lib/session-state";

describe("session state machine", () => {
  it("allows the creator and partner lifecycle transitions", () => {
    expect(canTransition("CREATED", "CREATOR_COMPLETED")).toBe(true);
    expect(canTransition("CREATOR_COMPLETED", "WAITING_FOR_PARTNER")).toBe(true);
    expect(canTransition("WAITING_FOR_PARTNER", "PARTNER_IN_PROGRESS")).toBe(true);
    expect(canTransition("PARTNER_IN_PROGRESS", "PARTNER_COMPLETED")).toBe(true);
    expect(canTransition("PARTNER_COMPLETED", "COMPLETED")).toBe(true);
    expect(canTransition("COMPLETED", "EXPIRED")).toBe(true);
  });

  it("rejects skipped states and changes after cancellation", () => {
    expect(canTransition("CREATED", "COMPLETED")).toBe(false);
    expect(canTransition("COMPLETED", "CREATED")).toBe(false);
    expect(canTransition("CANCELLED", "PARTNER_IN_PROGRESS")).toBe(false);
    expect(() => assertTransition("CREATED", "COMPLETED")).toThrow("Invalid session transition");
  });

  it("allows retakes only before a participant submits", () => {
    expect(canEditPhotos("creator", "CREATED", false)).toBe(true);
    expect(canEditPhotos("partner", "PARTNER_IN_PROGRESS", false)).toBe(true);
    expect(canEditPhotos("creator", "CREATED", true)).toBe(false);
    expect(canEditPhotos("partner", "COMPLETED", false)).toBe(false);
    expect(hasFourPoses([1, 2, 3, 4])).toBe(true);
    expect(hasFourPoses([1, 2, 2, 4])).toBe(false);
    expect(hasFourPoses([1, 2, 3])).toBe(false);
  });

  it("consumes only a live, unused, unrevoked invitation after creator completion", () => {
    const now = new Date();
    const base = { status: "WAITING_FOR_PARTNER" as const, consumed: false, revoked: false, expiresAt: new Date(now.getTime() + 1000), now };
    expect(canConsumeInvitation(base)).toBe(true);
    expect(canConsumeInvitation({ ...base, consumed: true })).toBe(false);
    expect(canConsumeInvitation({ ...base, revoked: true })).toBe(false);
    expect(canConsumeInvitation({ ...base, status: "CREATED" })).toBe(false);
    expect(canConsumeInvitation({ ...base, expiresAt: new Date(now.getTime() - 1) })).toBe(false);
  });
});
