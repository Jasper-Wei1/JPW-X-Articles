import { afterEach, describe, expect, it, vi } from "vitest";

import { writeRichClipboard, writeTextClipboard } from "../src/clipboard";

class TestClipboardItem {
  constructor(readonly values: Record<string, Blob>) {}
}

describe("rich clipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("writes HTML and Markdown fallback through the modern API", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("ClipboardItem", TestClipboardItem);
    vi.stubGlobal("navigator", { clipboard: { write } });

    await writeRichClipboard("<p>正文</p>", "```text\n正文\n```");

    expect(write).toHaveBeenCalledOnce();
    const item = write.mock.calls[0][0][0] as TestClipboardItem;
    expect(await item.values["text/html"].text()).toBe("<p>正文</p>");
    expect(await item.values["text/plain"].text()).toBe("```text\n正文\n```");
  });

  it("falls back to a controlled copy event when the modern API rejects", async () => {
    const data = new Map<string, string>();
    let copyHandler: ((event: ClipboardEvent) => void) | undefined;
    const fakeDocument = {
      addEventListener: vi.fn((_type: string, handler: (event: ClipboardEvent) => void) => {
        copyHandler = handler;
      }),
      execCommand: vi.fn(() => {
        copyHandler?.({
          clipboardData: {
            setData: (type: string, value: string) => data.set(type, value)
          },
          preventDefault: vi.fn()
        } as unknown as ClipboardEvent);
        return true;
      }),
      removeEventListener: vi.fn()
    };
    vi.stubGlobal("ClipboardItem", TestClipboardItem);
    vi.stubGlobal("navigator", {
      clipboard: { write: vi.fn().mockRejectedValue(new Error("denied")) }
    });
    vi.stubGlobal("document", fakeDocument);

    await writeRichClipboard("<p>正文</p>", "正文");

    expect(data.get("text/html")).toBe("<p>正文</p>");
    expect(data.get("text/plain")).toBe("正文");
    expect(fakeDocument.removeEventListener).toHaveBeenCalledWith("copy", copyHandler);
  });

  it("falls back to a plain-text copy event when writeText rejects", async () => {
    const data = new Map<string, string>();
    let copyHandler: ((event: ClipboardEvent) => void) | undefined;
    const fakeDocument = {
      addEventListener: vi.fn((_type: string, handler: (event: ClipboardEvent) => void) => {
        copyHandler = handler;
      }),
      execCommand: vi.fn(() => {
        copyHandler?.({
          clipboardData: {
            setData: (type: string, value: string) => data.set(type, value)
          },
          preventDefault: vi.fn()
        } as unknown as ClipboardEvent);
        return true;
      }),
      removeEventListener: vi.fn()
    };
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }
    });
    vi.stubGlobal("document", fakeDocument);

    await writeTextClipboard("纯 Markdown");

    expect(data.get("text/plain")).toBe("纯 Markdown");
    expect(data.has("text/html")).toBe(false);
    expect(fakeDocument.removeEventListener).toHaveBeenCalledWith("copy", copyHandler);
  });
});
