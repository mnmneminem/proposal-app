import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { validatePhotoUpload } from "../src/lib/image/validate";
import { createSessionSchema, joinSessionSchema, photoPoseSchema } from "../src/lib/validation/session";
import { applyMonochromePixels, containFit, coverCrop, getPhotostripFilter, getStripDimensions } from "../src/lib/photostrip/render";

describe("request and image validation", () => {
  it("normalizes names and rejects invalid pose numbers and invitation shapes", () => {
    expect(createSessionSchema.parse({ nickname: "  Alex ", message: " hello " })).toEqual({
      nickname: "Alex", message: "hello"
    });
    expect(() => createSessionSchema.parse({ nickname: " " })).toThrow();
    expect(photoPoseSchema.parse("4")).toBe(4);
    expect(() => photoPoseSchema.parse("5")).toThrow();
    expect(() => joinSessionSchema.parse({ token: "not-a-token", nickname: "Sam" })).toThrow();
  });

  it("decodes real image bytes and rejects mismatched or oversized uploads", async () => {
    const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: "#e8d2d0" } }).png().toBuffer();
    const valid = new File([png], "frame.png", { type: "image/png" });
    const image = await validatePhotoUpload(valid);
    expect(image.mimeType).toBe("image/png");
    expect(image.width).toBe(3);
    expect(image.height).toBe(2);
    await expect(validatePhotoUpload(new File([png], "wrong.jpg", { type: "image/jpeg" }))).rejects.toThrow("does not match");
    const tooLarge = new File([new Uint8Array(3 * 1024 * 1024 + 1)], "large.png", { type: "image/png" });
    await expect(validatePhotoUpload(tooLarge)).rejects.toThrow("smaller than 3 MB");
  });
});

describe("photostrip crop geometry", () => {
  it("center-crops instead of distorting portrait and landscape photos", () => {
    const landscape = coverCrop(1600, 900, 500, 300);
    expect(landscape.x).toBeGreaterThan(0);
    expect(landscape.width).toBeLessThan(1600);
    expect(landscape.height).toBeCloseTo(900);
    const portrait = coverCrop(900, 1600, 500, 300);
    expect(portrait.y).toBeGreaterThan(0);
    expect(portrait.height).toBeLessThan(1600);
  });

  it("fits a landscape source fully inside a portrait frame without cropping or stretching", () => {
    const fit = containFit(1600, 900, 600, 800);
    expect(fit.width).toBeCloseTo(600);
    expect(fit.height).toBeCloseTo(337.5);
    expect(fit.y).toBeGreaterThan(0);
    expect(fit.x).toBe(0);
  });

  it("keeps the monochrome presets and provides color filters without grayscale", () => {
    for (const preset of ["classic", "romantic", "analog"] as const) {
      expect(getPhotostripFilter(preset, "monochrome")).toContain("grayscale(1)");
      expect(getPhotostripFilter(preset, "color")).not.toContain("grayscale");
    }
  });

  it("can render monochrome photos when canvas filters are unavailable", () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128]);
    applyMonochromePixels(pixels);
    expect([...pixels]).toEqual([76, 76, 76, 255, 150, 150, 150, 128]);
  });

  it("exports portrait and square compositions instead of landscape strips", () => {
    const portrait = getStripDimensions("portrait");
    const square = getStripDimensions("square");
    expect(portrait.width / portrait.height).toBeLessThan(1);
    expect(square.width).toBe(square.height);
  });
});
