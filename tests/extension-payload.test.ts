import { describe, expect, it } from "vitest";

import {
  EXTENSION_PAYLOAD_PREFIX,
  LEGACY_EXTENSION_PAYLOAD_PREFIX,
  markdownWithImageMarkers,
  parseExtensionPayload,
  serializeExtensionPayload
} from "../src/extension-payload";

describe("Chrome extension payload", () => {
  it("round-trips a versioned title, Markdown body, and image data", () => {
    const serialized = serializeExtensionPayload({
      images: [{
        alt: "操作图",
        base64: "AQID",
        filename: "step.png",
        id: "image-1",
        mimeType: "image/png"
      }],
      markdown: "## 标题\n\n正文",
      title: "测试文章"
    });

    expect(serialized.startsWith(EXTENSION_PAYLOAD_PREFIX)).toBe(true);
    expect(parseExtensionPayload(serialized)).toEqual({
      images: [{
        alt: "操作图",
        base64: "AQID",
        filename: "step.png",
        id: "image-1",
        mimeType: "image/png"
      }],
      markdown: "## 标题\n\n正文",
      title: "测试文章",
      version: 2
    });
  });

  it("reads version 1 clipboard data and creates unique image markers", () => {
    expect(parseExtensionPayload(`${LEGACY_EXTENSION_PAYLOAD_PREFIX}${JSON.stringify({
      markdown: "正文",
      title: "旧文章",
      version: 1
    })}`)).toEqual({ markdown: "正文", title: "旧文章", version: 1 });
    expect(markdownWithImageMarkers("前【插入图片：a.png】后", [{ id: "image-1" }]))
      .toBe("前\n\n【XAP_IMAGE:image-1】\n\n后");
  });

  it("rejects ordinary clipboard text and malformed payloads", () => {
    expect(() => parseExtensionPayload("普通正文")).toThrow("没有 X Articles 扩展数据");
    expect(() => parseExtensionPayload(`${EXTENSION_PAYLOAD_PREFIX}{broken`)).toThrow("扩展数据已损坏");
  });

  it("rejects invalid or unsupported image payloads", () => {
    expect(() => serializeExtensionPayload({
      images: [{
        alt: "",
        base64: "AQID",
        filename: "vector.svg",
        id: "image-1",
        mimeType: "image/svg+xml"
      }],
      markdown: "正文",
      title: "测试"
    })).toThrow("invalid image");
  });
});
