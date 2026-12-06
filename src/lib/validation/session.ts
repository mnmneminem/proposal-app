import { z } from "zod";

export const nicknameSchema = z.string().trim().min(1).max(40);
export const createSessionSchema = z.object({
  nickname: nicknameSchema,
  message: z.string().trim().max(180).optional().default("")
});
export const joinSessionSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/),
  nickname: nicknameSchema
});
export const photoPoseSchema = z.coerce.number().int().min(1).max(4);
