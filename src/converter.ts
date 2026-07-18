import MarkdownIt from "markdown-it";
import type Renderer from "markdown-it/lib/renderer.mjs";
import type Token from "markdown-it/lib/token.mjs";

import type {
  ArticleCodeBlock,
  ArticleDocument,
  ArticleImage,
  ArticleWarning,
  ConvertArticleOptions,
  ResolvedImage
} from "./types";

type RenderMode = "clipboard" | "preview";

interface RenderEnvironment {
  codeBlocks: ArticleCodeBlock[];
  images: ArticleImage[];
  mode: RenderMode;
  resolveImage?: (source: string) => ResolvedImage | undefined;
  warnings: ArticleWarning[];
}

interface FirstHeading {
  endLine: number;
  startLine: number;
  title: string;
}

const markdown = new MarkdownIt({
  breaks: false,
  html: false,
  linkify: false,
  typographer: false
});

markdown.disable("table");

const defaultImageRenderer =
  markdown.renderer.rules.image ??
  ((tokens: Token[], index: number, options, _env, self: Renderer) =>
    self.renderToken(tokens, index, options));

markdown.renderer.rules.heading_open = (tokens, index, _options, rawEnvironment) => {
  const environment = rawEnvironment as RenderEnvironment;
  const level = Number(tokens[index].tag.slice(1));
  if (environment.mode === "clipboard") {
    if (level <= 2) return "<h1>";
    if (level === 3) return "<h2>";
  } else {
    if (level <= 2) return "<h2>";
    if (level === 3) return "<h3>";
  }
  return '<p class="xap-minor-heading"><strong>';
};

markdown.renderer.rules.heading_close = (tokens, index, _options, rawEnvironment) => {
  const environment = rawEnvironment as RenderEnvironment;
  const level = Number(tokens[index].tag.slice(1));
  if (environment.mode === "clipboard") {
    if (level <= 2) return "</h1>";
    if (level === 3) return "</h2>";
  } else {
    if (level <= 2) return "</h2>";
    if (level === 3) return "</h3>";
  }
  return "</strong></p>";
};

markdown.renderer.rules.fence = (tokens, index, _options, rawEnvironment) => {
  const environment = rawEnvironment as RenderEnvironment;
  const token = tokens[index];
  const language = sanitizeLanguage(token.info.trim().split(/\s+/u)[0] || "text");
  const content = token.content.replace(/\n$/u, "");
  const id = `code-${environment.codeBlocks.length + 1}`;
  environment.codeBlocks.push({ content, id, language });

  if (environment.mode === "preview") {
    return [
      `<section class="xap-code-block" data-code-id="${id}">`,
      '<div class="xap-code-header">',
      `<span>${escapeHtml(language)}</span>`,
      `<button class="clickable-icon xap-copy-code" data-copy-code="${id}" aria-label="复制代码块" title="复制代码块"></button>`,
      "</div>",
      `<pre><code class="language-${language}">${escapeHtml(content)}</code></pre>`,
      "</section>"
    ].join("");
  }

  return `<pre data-language="${language}"><code class="language-${language}" data-language="${language}">${escapeHtml(content)}</code></pre>`;
};

markdown.renderer.rules.code_block = markdown.renderer.rules.fence;

markdown.renderer.rules.code_inline = (tokens, index) =>
  escapeHtml(tokens[index].content);

markdown.renderer.rules.image = (tokens, index, options, rawEnvironment, self) => {
  const environment = rawEnvironment as RenderEnvironment;
  const token = tokens[index];
  const source = decodeImageSource(token.attrGet("src") ?? "");
  const alt = token.content || token.attrGet("alt") || "";
  const resolved = environment.resolveImage?.(source);

  if (!resolved) {
    addWarning(
      environment.warnings,
      "image",
      `找不到图片“${source || alt || "未命名图片"}”，其他正文仍可复制。`
    );
    return `<span class="xap-missing-image">【图片不可用：${escapeHtml(source || alt)}】</span>`;
  }

  const image: ArticleImage = {
    ...resolved,
    alt,
    id: `image-${environment.images.length + 1}`
  };
  environment.images.push(image);

  if (environment.mode === "clipboard") {
    return `<span class="xap-image-placeholder">【插入图片：${escapeHtml(image.filename)}】</span>`;
  }

  token.attrSet("src", image.url);
  token.attrSet("alt", alt);
  const renderedImage = defaultImageRenderer(tokens, index, options, environment, self);
  return [
    `<span class="xap-image" data-image-id="${image.id}">`,
    renderedImage,
    '<span class="xap-image-caption">',
    `<span>${escapeHtml(image.filename)}</span>`,
    `<button class="clickable-icon xap-copy-image" data-copy-image="${image.id}" aria-label="复制图片" title="复制图片"></button>`,
    "</span>",
    "</span>"
  ].join("");
};

export function convertArticle(options: ConvertArticleOptions): ArticleDocument {
  const fullMarkdown = stripFrontmatter(options.fullMarkdown);
  const title = extractTitle(fullMarkdown, options.fileName);
  const normalizedBody = normalizeObsidianImages(stripFrontmatter(options.bodyMarkdown));
  const bodyWithoutTitle = options.stripTitleFromBody === false
    ? normalizedBody.trim()
    : stripFirstH1(normalizedBody, title);
  const warnings = detectUnsupported(bodyWithoutTitle);

  const previewEnvironment: RenderEnvironment = {
    codeBlocks: [],
    images: [],
    mode: "preview",
    resolveImage: options.resolveImage,
    warnings: [...warnings]
  };
  const previewHtml = markdown.render(bodyWithoutTitle, previewEnvironment);

  const clipboardEnvironment: RenderEnvironment = {
    codeBlocks: [],
    images: [],
    mode: "clipboard",
    resolveImage: options.resolveImage,
    warnings: [...warnings]
  };
  const clipboardHtml = markdown.render(bodyWithoutTitle, clipboardEnvironment);
  const allWarnings = mergeWarnings(
    previewEnvironment.warnings,
    clipboardEnvironment.warnings
  );
  if (containsManualXBlockFormatting(bodyWithoutTitle)) {
    addWarning(
      allWarnings,
      "block-format",
      "“复制正文”实测只保留粗体、斜体、删除线和链接；使用“复制到扩展”可调用 X 的标题、列表和引用控件。"
    );
  }
  if (previewEnvironment.codeBlocks.length > 0) {
    addWarning(
      allWarnings,
      "code",
      "“复制正文”不会生成 X 原生代码块；使用“复制到扩展”可调用 X 的“插入 > 代码”流程。"
    );
  }

  return {
    clipboardHtml: `<article>${clipboardHtml}</article>`,
    clipboardHtmlBasic: `<article>${toBasicClipboardHtml(clipboardHtml)}</article>`,
    clipboardText: markdownForClipboard(bodyWithoutTitle),
    codeBlocks: previewEnvironment.codeBlocks,
    images: previewEnvironment.images,
    previewHtml,
    title,
    warnings: allWarnings
  };
}

export function extractTitle(markdownSource: string, fileName: string): string {
  const heading = findFirstH1(markdownSource);
  return heading ? inlineMarkdownToText(heading.title) : fileName.replace(/\.md$/iu, "");
}

export function findFirstH1Line(markdownSource: string): number | undefined {
  return findFirstH1(markdownSource)?.startLine;
}

export function stripFirstH1(markdownSource: string, expectedTitle?: string): string {
  const heading = findFirstH1(markdownSource);
  if (!heading) return markdownSource.trim();
  if (expectedTitle && inlineMarkdownToText(heading.title) !== expectedTitle) {
    return markdownSource.trim();
  }
  const lines = markdownSource.split("\n");
  lines.splice(heading.startLine, heading.endLine - heading.startLine);
  return lines.join("\n").trim();
}

function findFirstH1(markdownSource: string): FirstHeading | undefined {
  const tokens = markdown.parse(markdownSource, {});
  for (let index = 0; index < tokens.length - 1; index += 1) {
    const token = tokens[index];
    if (token.type !== "heading_open" || token.tag !== "h1" || !token.map) continue;
    const inlineToken = tokens[index + 1];
    if (inlineToken.type !== "inline") continue;
    return {
      endLine: token.map[1],
      startLine: token.map[0],
      title: inlineToken.content
    };
  }
  return undefined;
}

function normalizeObsidianImages(markdownSource: string): string {
  return markdownSource.replace(
    /!\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/gu,
    (_match, source: string, alt?: string) => {
      const label = alt?.trim() || source.split("/").pop() || source;
      return `![${escapeMarkdownLabel(label)}](xap-image:${encodeURIComponent(source.trim())})`;
    }
  );
}

function decodeImageSource(source: string): string {
  if (!source.startsWith("xap-image:")) return source;
  try {
    return decodeURIComponent(source.slice("xap-image:".length));
  } catch {
    return source.slice("xap-image:".length);
  }
}

function detectUnsupported(markdownSource: string): ArticleWarning[] {
  const warnings: ArticleWarning[] = [];
  if (/^\s*\|?.+\|.+\n\s*\|?\s*:?-{3,}/mu.test(markdownSource)) {
    addWarning(warnings, "table", "检测到 Markdown 表格，第一版不会转换为 X 表格。可以改成列表后再复制。");
  }
  if (/^\s*>\s*\[![^\]]+\]/mu.test(markdownSource)) {
    addWarning(warnings, "callout", "检测到 Obsidian Callout，第一版只会按普通引用文本处理。");
  }
  if (/\[\^[^\]]+\](?::)?/u.test(markdownSource)) {
    addWarning(warnings, "footnote", "检测到脚注，第一版不会生成 X 脚注结构。脚注标记会作为普通文字保留。");
  }
  if (/^\s*\$\$|\$[^\n$]+\$/mu.test(markdownSource)) {
    addWarning(warnings, "math", "检测到数学公式，第一版不会渲染公式。公式源码会作为普通文字保留。");
  }
  return warnings;
}

function containsManualXBlockFormatting(markdownSource: string): boolean {
  return markdown.parse(markdownSource, {}).some((token) =>
    token.type === "heading_open"
    || token.type === "bullet_list_open"
    || token.type === "ordered_list_open"
    || token.type === "blockquote_open"
  );
}

function markdownForClipboard(markdownSource: string): string {
  return markdownSource
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/gu, (_match, alt: string, source: string) => {
      const decoded = decodeImageSource(source);
      return `【插入图片：${decoded.split("/").pop() || alt || decoded}】`;
    })
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function toBasicClipboardHtml(html: string): string {
  return html
    .replace(/\sdata-language="[^"]*"/gu, "")
    .replace(/\sclass="language-[^"]*"/gu, "");
}

function stripFrontmatter(markdownSource: string): string {
  return markdownSource.replace(/^---\s*\n[\s\S]*?\n---\s*(?:\n|$)/u, "");
}

function inlineMarkdownToText(value: string): string {
  const tokens = markdown.parseInline(value, {});
  return collectInlineText(tokens).trim();
}

function collectInlineText(tokens: Token[]): string {
  let result = "";
  for (const token of tokens) {
    if (token.children) {
      result += collectInlineText(token.children);
      continue;
    }
    if (token.type === "text" || token.type === "code_inline") {
      result += token.content;
    } else if (token.type === "image") {
      result += token.content;
    } else if (token.type === "softbreak" || token.type === "hardbreak") {
      result += " ";
    }
  }
  return result;
}

function sanitizeLanguage(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_+#.-]/gu, "") || "text";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;")
    .replace(/'/gu, "&#039;");
}

function escapeMarkdownLabel(value: string): string {
  return value.replace(/([\\\]])/gu, "\\$1");
}

function addWarning(
  warnings: ArticleWarning[],
  kind: ArticleWarning["kind"],
  message: string
): void {
  if (!warnings.some((warning) => warning.kind === kind && warning.message === message)) {
    warnings.push({ kind, message });
  }
}

function mergeWarnings(...warningGroups: ArticleWarning[][]): ArticleWarning[] {
  const merged: ArticleWarning[] = [];
  for (const warnings of warningGroups) {
    for (const warning of warnings) addWarning(merged, warning.kind, warning.message);
  }
  return merged;
}
