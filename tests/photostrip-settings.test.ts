import { describe, expect, it } from "vitest";
import { defaultPhotostripSettings, photostripSettingsSchema } from "../src/lib/photostrip/settings";

describe("photostrip settings", () => {
  it("provides valid defaults", () => {
    expect(photostripSettingsSchema.parse(defaultPhotostripSettings)).toEqual(defaultPhotostripSettings);
  });

  it("accepts a reordered pose list and shared output options", () => {
    const settings = {
      ...defaultPhotostripSettings,
      preset: "analog",
      colorMode: "color",
      layout: "square",
      poseOrder: [3, 1, 4, 2],
      swapPositions: true
    };

    expect(photostripSettingsSchema.parse(settings)).toEqual(settings);
  });

  it("rejects duplicated poses and unknown options", () => {
    expect(photostripSettingsSchema.safeParse({
      ...defaultPhotostripSettings,
      poseOrder: [1, 2, 2, 4]
    }).success).toBe(false);
    expect(photostripSettingsSchema.safeParse({
      ...defaultPhotostripSettings,
      extra: true
    }).success).toBe(false);
  });
});
