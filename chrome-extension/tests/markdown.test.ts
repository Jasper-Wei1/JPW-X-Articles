import { describe, expect, it } from "vitest";

import { parseMarkdownBlocks } from "../src/markdown";

describe("Chrome extension Markdown parser", () => {
  it("builds native X block candidates and preserves inline formatting", () => {
    const blocks = parseMarkdownBlocks([
      "## 一级标题",
      "",
      "### 二级标题",
      "",
      "正文有 **粗体**、*斜体*、~~删除线~~、`行内代码` 和 [链接](https://x.com)。",
      "",
      "> 一段引用",
      "",
      "1. 第一项",
      "2. 第二项",
      "",
      "```bash",
      "echo \"<ready> && safe\"",
      "```"
    ].join("\n"));

    expect(blocks.map((block) => block.kind)).toEqual([
      "heading",
      "subheading",
      "paragraph",
      "quote",
      "list",
      "code"
    ]);
    expect(blocks[2]).toMatchObject({
      html: expect.stringContaining("<strong>粗体</strong>"),
      kind: "paragraph",
      text: expect.stringContaining("行内代码")
    });
    expect(blocks[2]).toMatchObject({ html: expect.not.stringContaining("<code>") });
    expect(blocks[4]).toMatchObject({ kind: "list", ordered: true });
    expect(blocks[5]).toEqual({
      kind: "code",
      language: "bash",
      text: 'echo "<ready> && safe"'
    });
  });

  it("normalizes code language aliases and image placeholders", () => {
    const blocks = parseMarkdownBlocks("![操作图](assets/step.png)\n\n```ts\nconst ok = true;\n```");
    expect(blocks[0]).toMatchObject({
      html: "【插入图片：操作图】",
      kind: "paragraph",
      text: "【插入图片：操作图】"
    });
    expect(blocks[1]).toMatchObject({ kind: "code", language: "typescript" });
  });

  it("turns uniquely marked extension images into image blocks", () => {
    const blocks = parseMarkdownBlocks([
      "导入前文字",
      "",
      "【XAP_IMAGE:image-1】",
      "",
      "导入后文字"
    ].join("\n"), [{
      alt: "操作图",
      base64: "AQID",
      filename: "step.png",
      id: "image-1",
      mimeType: "image/png"
    }]);

    expect(blocks.map((block) => block.kind)).toEqual(["paragraph", "image", "paragraph"]);
    expect(blocks[1]).toEqual({
      image: {
        alt: "操作图",
        base64: "AQID",
        filename: "step.png",
        id: "image-1",
        mimeType: "image/png"
      },
      kind: "image"
    });
  });

  it("creates one rich-text block for a Markdown table", () => {
    const blocks = parseMarkdownBlocks([
      "| 工具 | 用途 |",
      "| --- | --- |",
      "| **Obsidian** | [写作](https://obsidian.md) |",
      "| X Articles | 发布 |"
    ].join("\n"));

    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual({
      columns: 2,
      html: '<table><thead><tr><th>工具</th><th>用途</th></tr></thead><tbody><tr><td><strong>Obsidian</strong></td><td><a href="https://obsidian.md">写作</a></td></tr><tr><td>X Articles</td><td>发布</td></tr></tbody></table>',
      kind: "table",
      markdown: "| 工具 | 用途 |\n| --- | --- |\n| **Obsidian** | [写作](https://obsidian.md) |\n| X Articles | 发布 |",
      rows: 3,
      text: "工具\t用途\nObsidian\t写作\nX Articles\t发布"
    });
  });
});
