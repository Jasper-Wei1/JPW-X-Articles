import { describe, expect, it } from "vitest";

import {
  EXTENSION_PAYLOAD_PREFIX,
  parseExtensionPayload,
  serializeExtensionPayload
} from "../src/extension-payload";

describe("Chrome extension payload", () => {
  it("round-trips a versioned title and Markdown body", () => {
    const serialized = serializeExtensionPayload({
      markdown: "## 标题\n\n正文",
      title: "测试文章"
    });

    expect(serialized.startsWith(EXTENSION_PAYLOAD_PREFIX)).toBe(true);
    expect(parseExtensionPayload(serialized)).toEqual({
      markdown: "## 标题\n\n正文",
      title: "测试文章",
      version: 1
    });
  });

  it("rejects ordinary clipboard text and malformed payloads", () => {
    expect(() => parseExtensionPayload("普通正文")).toThrow("没有 X Articles 扩展数据");
    expect(() => parseExtensionPayload(`${EXTENSION_PAYLOAD_PREFIX}{broken`)).toThrow("扩展数据已损坏");
  });
});
