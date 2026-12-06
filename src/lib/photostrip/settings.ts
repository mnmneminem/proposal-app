import { z } from "zod";

export const photostripSettingsSchema = z.object({
  preset: z.enum(["classic", "romantic", "analog"]),
  colorMode: z.enum(["monochrome", "color"]),
  layout: z.enum(["portrait", "square"]),
  poseOrder: z.array(z.number().int().min(1).max(4))
    .length(4)
    .refine((poses) => new Set(poses).size === 4, "Pose order must contain each pose exactly once."),
  swapPositions: z.boolean()
}).strict();

export type PhotostripSettings = z.infer<typeof photostripSettingsSchema>;

export const defaultPhotostripSettings: PhotostripSettings = {
  preset: "classic",
  colorMode: "monochrome",
  layout: "portrait",
  poseOrder: [1, 2, 3, 4],
  swapPositions: false
};
