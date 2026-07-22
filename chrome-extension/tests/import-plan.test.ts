import { describe, expect, it } from "vitest";

import { buildImportPlan, summarizePlan } from "../src/import-plan";

describe("Chrome extension import plan", () => {
  it("summarizes blocks and reports manual image positions", () => {
    const plan = buildImportPlan({
      markdown: "## 判断\n\n正文\n\n- A\n- B\n\n```text\nok\n```\n\n【插入图片：step.png】",
      title: "文章标题",
      version: 1
    });

    expect(plan.title).toBe("文章标题");
    expect(summarizePlan(plan)).toBe("5 个内容块 · 1 个列表 · 1 个代码块");
    expect(plan.warnings).toEqual(["保留了 1 个图片位置，请在 X 中手动插入图片"]);
  });

  it("rejects an empty body", () => {
    expect(() => buildImportPlan({ markdown: "   ", title: "标题", version: 1 }))
      .toThrow("文章正文没有可导入的内容");
  });

  it("warns when a fenced code language will use X Plain Text", () => {
    const plan = buildImportPlan({
      markdown: "```bash\necho ok\n```",
      title: "文章标题",
      version: 1
    });

    expect(plan.warnings).toEqual([
      "代码块已按 Plain Text 插入，代码内容和复制按钮会保留"
    ]);
  });

  it("includes Markdown tables in the import summary", () => {
    const plan = buildImportPlan({
      markdown: "| A | B |\n| --- | --- |\n| 1 | 2 |",
      title: "表格文章",
      version: 1
    });

    expect(plan.blocks).toHaveLength(1);
    expect(plan.blocks[0]).toMatchObject({
      columns: 2,
      kind: "table",
      markdown: "| A | B |\n| --- | --- |\n| 1 | 2 |",
      rows: 2,
      text: "A\tB\n1\t2"
    });
    expect(summarizePlan(plan)).toBe("1 个内容块 · 1 个表格");
    expect(plan.warnings).toEqual([
      "X 原生表格会保留行列、文本和链接，但会移除单元格内的粗体等强调格式"
    ]);
  });

  it("includes uploaded image blocks in document order", () => {
    const plan = buildImportPlan({
      images: [{
        alt: "操作图",
        base64: "AQID",
        filename: "step.png",
        id: "image-1",
        mimeType: "image/png"
      }],
      markdown: "导入前\n\n【XAP_IMAGE:image-1】\n\n导入后",
      title: "图片文章",
      version: 2
    });

    expect(plan.blocks.map((block) => block.kind)).toEqual(["paragraph", "image", "paragraph"]);
    expect(summarizePlan(plan)).toBe("3 个内容块 · 1 张图片");
    expect(plan.warnings).toEqual([]);
  });

  it("rejects a mismatched image marker", () => {
    expect(() => buildImportPlan({
      images: [{
        alt: "操作图",
        base64: "AQID",
        filename: "step.png",
        id: "image-1",
        mimeType: "image/png"
      }],
      markdown: "正文",
      title: "图片文章",
      version: 2
    })).toThrow("图片数据与正文位置不一致");
  });
});
