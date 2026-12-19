import { describe, expect, it } from "vitest";
import { watermarkAdPhoto } from "./ad-photo-watermark";

describe("watermark foto annunci", () => {
  it("lascia invariati i formati non processabili, con overlay come fallback", async () => {
    const file = new File(["gif"], "foto.gif", { type: "image/gif" });
    await expect(watermarkAdPhoto(file)).resolves.toBe(file);
  });
});
