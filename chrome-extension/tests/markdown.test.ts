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
});
