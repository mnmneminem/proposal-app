export type SessionStatus =
  | "CREATED"
  | "CREATOR_COMPLETED"
  | "WAITING_FOR_PARTNER"
  | "PARTNER_IN_PROGRESS"
  | "PARTNER_COMPLETED"
  | "COMPLETED"
  | "EXPIRED"
  | "CANCELLED";

const transitions: Record<SessionStatus, readonly SessionStatus[]> = {
  CREATED: ["CREATOR_COMPLETED", "EXPIRED", "CANCELLED"],
  CREATOR_COMPLETED: ["WAITING_FOR_PARTNER", "PARTNER_IN_PROGRESS", "EXPIRED", "CANCELLED"],
  WAITING_FOR_PARTNER: ["PARTNER_IN_PROGRESS", "EXPIRED", "CANCELLED"],
  PARTNER_IN_PROGRESS: ["PARTNER_COMPLETED", "EXPIRED", "CANCELLED"],
  PARTNER_COMPLETED: ["COMPLETED", "EXPIRED", "CANCELLED"],
  COMPLETED: ["EXPIRED", "CANCELLED"],
  EXPIRED: [],
  CANCELLED: []
};

export function canTransition(from: SessionStatus, to: SessionStatus): boolean {
  return transitions[from].includes(to);
}

export function assertTransition(from: SessionStatus, to: SessionStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid session transition: ${from} -> ${to}`);
  }
}

export function canEditPhotos(role: "creator" | "partner", status: SessionStatus, submitted: boolean): boolean {
  if (submitted) return false;
  return role === "creator" ? status === "CREATED" : status === "PARTNER_IN_PROGRESS";
}

export function hasFourPoses(poses: number[]): boolean {
  return poses.length === 4 && new Set(poses).size === 4
    && poses.every((pose) => Number.isInteger(pose) && pose >= 1 && pose <= 4);
}

export function canConsumeInvitation(input: {
  status: SessionStatus;
  consumed: boolean;
  revoked: boolean;
  expiresAt: Date;
  now: Date;
}): boolean {
  return !input.consumed && !input.revoked && input.expiresAt > input.now
    && (input.status === "CREATOR_COMPLETED" || input.status === "WAITING_FOR_PARTNER");
}
