import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { convertArticle } from "../src/converter";

const pendingContentDirectory = resolve(
  process.cwd(),
  "../../../01-内容生产/02-待发布的内容"
);

function findProjectArticle(): { fileName: string; source: string } {
  for (const fileName of readdirSync(pendingContentDirectory)) {
    if (!fileName.endsWith(".md")) continue;
    const source = readFileSync(resolve(pendingContentDirectory, fileName), "utf8");
    if (source.includes("# 手把手教你搭GPT Live个性化口语练习系统")) {
      return { fileName, source };
    }
  }
  throw new Error("找不到 GPT Live 个人定制口语练习系统真实稿件");
}

describe("project article integration", () => {
  it("converts the current GPT Live long article and preserves fenced prompt blocks", () => {
    const { fileName, source } = findProjectArticle();
    const document = convertArticle({
      bodyMarkdown: source,
      fileName,
      fullMarkdown: source
    });

    expect(document.title).toBe("手把手教你搭GPT Live个性化口语练习系统");
    expect(document.codeBlocks.length).toBeGreaterThanOrEqual(5);
    expect(document.codeBlocks.every((block) => block.language === "text")).toBe(true);
    expect(document.previewHtml).toContain("xap-code-block");
    expect(document.clipboardHtml).toContain('class="language-text"');
    expect(document.clipboardText).toContain("```text");
    expect(document.clipboardText).not.toContain("# 手把手教你搭GPT Live个性化口语练习系统");
  });
});
