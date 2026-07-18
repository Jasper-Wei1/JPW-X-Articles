import { describe, expect, it } from "vitest";

import { inferImageMimeType, mimeTypeForPath } from "../src/image-mime";

describe("image MIME inference", () => {
  it("uses a valid response content type when available", () => {
    expect(inferImageMimeType("image/jpeg; charset=binary", "https://example.com/image.png"))
      .toBe("image/jpeg");
  });

  it("falls back to the URL extension", () => {
    expect(inferImageMimeType(undefined, "https://example.com/image.webp?size=large"))
      .toBe("image/webp");
    expect(mimeTypeForPath("photo.JPEG")).toBe("image/jpeg");
  });

  it("forces unknown bytes through image decoding instead of claiming PNG", () => {
    expect(inferImageMimeType("application/octet-stream", "https://example.com/image"))
      .toBe("application/octet-stream");
  });
});
