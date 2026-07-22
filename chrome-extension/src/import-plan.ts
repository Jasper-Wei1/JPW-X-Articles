import type { XArticlesExtensionPayload } from "../../src/extension-payload";
import { parseMarkdownBlocks, type ArticleBlock } from "./markdown";

export interface ImportPlan {
  blocks: ArticleBlock[];
  title: string;
  warnings: string[];
}

export function buildImportPlan(payload: XArticlesExtensionPayload): ImportPlan {
  const images = payload.version === 2 ? payload.images : [];
  validateImageMarkers(payload.markdown, images);
  const blocks = parseMarkdownBlocks(payload.markdown, images);
  if (blocks.length === 0) throw new Error("文章正文没有可导入的内容");

  const warnings: string[] = [];
  const legacyImageCount = (payload.markdown.match(/【插入图片：/gu) ?? []).length;
  if (legacyImageCount > 0) warnings.push(`保留了 ${legacyImageCount} 个图片位置，请在 X 中手动插入图片`);
  if (blocks.some((block) => block.kind === "code" && block.language !== "text")) {
    warnings.push("代码块已按 Plain Text 插入，代码内容和复制按钮会保留");
  }
  if (blocks.some((block) => block.kind === "table")) {
    warnings.push("X 原生表格会保留行列、文本和链接，但会移除单元格内的粗体等强调格式");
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
  const tableCount = plan.blocks.filter((block) => block.kind === "table").length;
  const imageCount = plan.blocks.filter((block) => block.kind === "image").length;
  const details = [`${plan.blocks.length} 个内容块`];
  if (listCount > 0) details.push(`${listCount} 个列表`);
  if (tableCount > 0) details.push(`${tableCount} 个表格`);
  if (imageCount > 0) details.push(`${imageCount} 张图片`);
  if (codeCount > 0) details.push(`${codeCount} 个代码块`);
  return details.join(" · ");
}

function validateImageMarkers(
  markdown: string,
  images: readonly { id: string }[]
): void {
  if (images.length === 0) return;
  const markers = [...markdown.matchAll(/【XAP_IMAGE:(image-[1-9]\d*)】/gu)].map((match) => match[1]);
  if (markers.length !== images.length) {
    throw new Error("图片数据与正文位置不一致，请回到 Obsidian 重新复制文章");
  }
  const imageIds = new Set(images.map((image) => image.id));
  if (new Set(markers).size !== markers.length || markers.some((id) => !imageIds.has(id))) {
    throw new Error("图片数据与正文位置不一致，请回到 Obsidian 重新复制文章");
  }
}
