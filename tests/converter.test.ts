import { describe, expect, it } from "vitest";

import { convertArticle, extractTitle, stripFirstH1 } from "../src/converter";
import { VALIDATION_SAMPLE_MARKDOWN } from "../src/validation-sample";

describe("title extraction", () => {
  it("uses the first H1 and removes inline markdown", () => {
    expect(extractTitle("# **我的** [文章](https://x.com)\n\n正文", "fallback.md")).toBe("我的 文章");
  });

  it("preserves literal underscores and inline code in the title", () => {
    expect(extractTitle("# GPT_Live 与 `Codex`", "fallback.md")).toBe("GPT_Live 与 Codex");
  });

  it("falls back to the note filename", () => {
    expect(extractTitle("没有标题", "长期思考.md")).toBe("长期思考");
  });

  it("removes only the first H1 from the copied body", () => {
    expect(stripFirstH1("# 标题\n\n正文\n\n# 第二个标题")).toBe("正文\n\n# 第二个标题");
  });

  it("does not mistake a hash inside a code block for the title", () => {
    const markdown = "```bash\n# 这不是标题\necho ok\n```\n\n正文";
    expect(extractTitle(markdown, "真实文件名.md")).toBe("真实文件名");
    expect(stripFirstH1(markdown)).toBe(markdown);
  });
});

describe("X Articles conversion", () => {
  it("keeps the built-in validation sample synthetic and complete", () => {
    const document = convertArticle({
      bodyMarkdown: VALIDATION_SAMPLE_MARKDOWN,
      fileName: "validation.md",
      fullMarkdown: VALIDATION_SAMPLE_MARKDOWN
    });

    expect(document.title).toBe("X Articles Preview 验收测试");
    expect(document.codeBlocks.map((block) => block.language)).toEqual(["text", "bash"]);
    expect(document.clipboardText).toContain("npx petdex install pixel-coder");
    expect(document.clipboardText).toContain("### 次级标题");
    expect(document.clipboardText).toContain("【插入图片：验收示例.png】");
    expect(document.previewHtml).toContain("<h3>次级标题</h3>");
    expect(document.clipboardHtml).toContain("<h2>次级标题</h2>");
    expect(document.clipboardText).toContain("  indent: <keep> & verify\n\nfinal line");
    expect(document.clipboardText).toContain('echo "ready && safe"');
    expect(document.clipboardText).not.toContain("GPT Live");
  });

  it("maps supported rich text and native code block semantics", () => {
    const document = convertArticle({
      bodyMarkdown: [
        "# 标题",
        "",
        "## 判断",
        "",
        "这是 **粗体**、*斜体*、~~删除线~~、`行内代码` 和 [链接](https://x.com)。",
        "",
        "- 第一项",
        "- 第二项",
        "",
        "> 一段引用",
        "",
        "```bash",
        "npx petdex install 宠物名称",
        "```"
      ].join("\n"),
      fileName: "fallback.md",
      fullMarkdown: "# 标题\n\n正文"
    });

    expect(document.title).toBe("标题");
    expect(document.previewHtml).toContain("<h2>判断</h2>");
    expect(document.clipboardHtml).toContain("<h1>判断</h1>");
    expect(document.previewHtml).toContain("xap-code-block");
    expect(document.clipboardHtml).toContain('<pre data-language="bash"><code class="language-bash" data-language="bash">');
    expect(document.clipboardHtmlBasic).toContain("<pre><code>");
    expect(document.clipboardText).toContain("```bash\nnpx petdex install 宠物名称\n```");
    expect(document.clipboardHtml).toContain("<strong>粗体</strong>");
    expect(document.clipboardHtml).toContain("<em>斜体</em>");
    expect(document.clipboardHtml).toContain("<s>删除线</s>");
    expect(document.clipboardHtml).toContain('<a href="https://x.com">链接</a>');
    expect(document.clipboardHtml).toContain("<ul>");
    expect(document.clipboardHtml).toContain("<blockquote>");
    expect(document.clipboardHtml).toContain("行内代码");
    expect(document.clipboardHtml).not.toContain("<code>行内代码</code>");
    expect(document.clipboardHtml).not.toContain("<h1>标题</h1>");
    expect(document.codeBlocks).toEqual([
      {
        content: "npx petdex install 宠物名称",
        id: "code-1",
        language: "bash"
      }
    ]);
    expect(document.warnings).toContainEqual({
      kind: "code",
      message: "“复制正文”不会生成 X 原生代码块；使用“复制到扩展”可调用 X 的“插入 > 代码”流程。"
    });
    expect(document.warnings).toContainEqual({
      kind: "block-format",
      message: "“复制正文”实测只保留粗体、斜体、删除线和链接；使用“复制到扩展”可调用 X 的标题、列表和引用控件。"
    });
  });

  it("renders Markdown tables in previews and rich clipboard HTML", () => {
    const document = convertArticle({
      bodyMarkdown: [
        "# 标题",
        "",
        "| 工具 | 用途 |",
        "| --- | --- |",
        "| **Obsidian** | [写作](https://obsidian.md) |",
        "| X Articles | 发布 |"
      ].join("\n"),
      fileName: "fallback.md",
      fullMarkdown: "# 标题"
    });

    expect(document.previewHtml).toContain("<table>");
    expect(document.previewHtml).toContain("<th>工具</th>");
    expect(document.previewHtml).toContain("<strong>Obsidian</strong>");
    expect(document.clipboardHtml).toContain('<a href="https://obsidian.md">写作</a>');
    expect(document.clipboardHtmlBasic).toContain("<tbody>");
    expect(document.clipboardText).toContain("| **Obsidian** | [写作](https://obsidian.md) |");
    expect(document.warnings).toContainEqual({
      kind: "table",
      message: "检测到 Markdown 表格；“复制到扩展”会生成 X 原生表格，“复制正文”仍可能被 X 压平。"
    });
  });

  it("supports Obsidian and Markdown images with placeholders", () => {
    const document = convertArticle({
      bodyMarkdown: "# 标题\n\n![[素材/截图.png|操作截图]]\n\n![远程图](https://example.com/a.jpg)",
      fileName: "fallback.md",
      fullMarkdown: "# 标题",
      resolveImage: (source) => ({
        filename: source.split("/").pop() || "image",
        source,
        url: `app://local/${encodeURIComponent(source)}`
      })
    });

    expect(document.images).toHaveLength(2);
    expect(document.previewHtml).toContain("data-copy-image");
    expect(document.previewHtml).not.toContain("<figure");
    expect(document.clipboardHtml).not.toContain("<p><p>");
    expect(document.clipboardHtml).toContain("【插入图片：截图.png】");
    expect(document.clipboardHtml).toContain("【插入图片：a.jpg】");
  });

  it("warns instead of silently claiming unsupported formats", () => {
    const document = convertArticle({
      bodyMarkdown: [
        "# 标题",
        "",
        "| A | B |",
        "| --- | --- |",
        "| 1 | 2 |",
        "",
        "> [!NOTE]",
        "> 提示",
        "",
        "脚注[^1] 与 $x + y$。",
        "",
        "[^1]: 来源"
      ].join("\n"),
      fileName: "fallback.md",
      fullMarkdown: "# 标题"
    });

    expect(document.warnings.map((warning) => warning.kind)).toEqual([
      "table",
      "callout",
      "footnote",
      "math",
      "block-format"
    ]);
  });

  it("keeps title extraction from the full note when converting a selection", () => {
    const document = convertArticle({
      bodyMarkdown: "只转换这一段 **选中的内容**。",
      fileName: "fallback.md",
      fullMarkdown: "# 完整文章标题\n\n未选择的正文"
    });

    expect(document.title).toBe("完整文章标题");
    expect(document.clipboardHtml).toContain("选中的内容");
    expect(document.clipboardHtml).not.toContain("未选择的正文");
  });

  it("does not remove a different H1 at the start of a selection", () => {
    const document = convertArticle({
      bodyMarkdown: "# 选中的后续章节\n\n这一节需要保留。",
      fileName: "fallback.md",
      fullMarkdown: "# 完整文章标题\n\n前文\n\n# 选中的后续章节",
      stripTitleFromBody: false
    });

    expect(document.title).toBe("完整文章标题");
    expect(document.clipboardHtml).toContain("选中的后续章节");
    expect(document.clipboardHtml).toContain("这一节需要保留");
  });

  it("strips frontmatter, maps minor headings, nested lists, and escapes code", () => {
    const document = convertArticle({
      bodyMarkdown: [
        "---",
        "status: draft",
        "---",
        "# 标题",
        "",
        "#### 较低层级",
        "",
        "- 一级",
        "  - 二级",
        "",
        "```text",
        "<script>alert(\"x\")</script>",
        "```"
      ].join("\n"),
      fileName: "fallback.md",
      fullMarkdown: "---\nstatus: draft\n---\n# 标题"
    });

    expect(document.title).toBe("标题");
    expect(document.previewHtml).toContain('<p class="xap-minor-heading"><strong>较低层级</strong></p>');
    expect(document.clipboardHtml).toContain("<ul>");
    expect(document.clipboardHtml).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(document.clipboardText).not.toContain("status: draft");
    expect(document.clipboardText).toContain('```text\n<script>alert("x")</script>\n```');
  });
});
