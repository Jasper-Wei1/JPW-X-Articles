import type { XArticlesExtensionPayload } from "../../src/extension-payload";
import { parseMarkdownBlocks, type ArticleBlock } from "./markdown";

export interface ImportPlan {
  blocks: ArticleBlock[];
  title: string;
  warnings: string[];
}

export function buildImportPlan(payload: XArticlesExtensionPayload): ImportPlan {
  const blocks = parseMarkdownBlocks(payload.markdown);
  if (blocks.length === 0) throw new Error("文章正文没有可导入的内容");

  const warnings: string[] = [];
  const imageCount = (payload.markdown.match(/【插入图片：/gu) ?? []).length;
  if (imageCount > 0) warnings.push(`保留了 ${imageCount} 个图片位置，请在 X 中手动插入图片`);
  if (blocks.some((block) => block.kind === "code" && block.language !== "text")) {
    warnings.push("代码块已按 Plain Text 插入，代码内容和复制按钮会保留");
  }

  return {
    blocks,
    title: payload.title.trim(),
    warnings
  };
}

export function summarizePlan(plan: ImportPlan): string {
  const codeCount = plan.blocks.filter((block) => block.kind === "code").length;
  const listCount = plan.blocks.filter((block) => block.kind === "list").length;
  const details = [`${plan.blocks.length} 个内容块`];
  if (listCount > 0) details.push(`${listCount} 个列表`);
  if (codeCount > 0) details.push(`${codeCount} 个代码块`);
  return details.join(" · ");
}
