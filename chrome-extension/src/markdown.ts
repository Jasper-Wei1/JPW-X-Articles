import MarkdownIt from "markdown-it";
import type Token from "markdown-it/lib/token.mjs";

export interface RichText {
  html: string;
  text: string;
}

export type ArticleBlock =
  | ({ kind: "heading" | "paragraph" | "quote" | "subheading" } & RichText)
  | { items: RichText[]; kind: "list"; ordered: boolean }
  | { kind: "code"; language: string; text: string };

const markdown = new MarkdownIt({
  breaks: false,
  html: false,
  linkify: false,
  typographer: false
});

markdown.disable("table");
markdown.renderer.rules.code_inline = (tokens, index) => escapeHtml(tokens[index].content);
markdown.renderer.rules.image = (tokens, index) => {
  const token = tokens[index];
  const source = token.attrGet("src") ?? "";
  const label = token.content || fileNameFromSource(source) || "图片";
  return `【插入图片：${escapeHtml(label)}】`;
};

export function parseMarkdownBlocks(source: string): ArticleBlock[] {
  const tokens = markdown.parse(source, {});
  const blocks: ArticleBlock[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];

    if (token.type === "heading_open") {
      const inline = tokens[index + 1];
      if (inline?.type === "inline") {
        const level = Number(token.tag.slice(1));
        blocks.push({
          ...renderInline(inline),
          kind: level <= 2 ? "heading" : "subheading"
        });
      }
      index += 2;
      continue;
    }

    if (token.type === "paragraph_open") {
      const inline = tokens[index + 1];
      if (inline?.type === "inline") blocks.push({ ...renderInline(inline), kind: "paragraph" });
      index += 2;
      continue;
    }

    if (token.type === "blockquote_open") {
      const end = findMatchingClose(tokens, index, "blockquote_open", "blockquote_close");
      const rich = collectInlineRange(tokens, index + 1, end);
      if (rich.text.trim()) blocks.push({ ...rich, kind: "quote" });
      index = end;
      continue;
    }

    if (token.type === "bullet_list_open" || token.type === "ordered_list_open") {
      const end = findMatchingClose(
        tokens,
        index,
        token.type,
        token.type === "bullet_list_open" ? "bullet_list_close" : "ordered_list_close"
      );
      const items = collectListItems(tokens, index + 1, end);
      if (items.length > 0) {
        blocks.push({
          items,
          kind: "list",
          ordered: token.type === "ordered_list_open"
        });
      }
      index = end;
      continue;
    }

    if (token.type === "fence" || token.type === "code_block") {
      blocks.push({
        kind: "code",
        language: normalizeLanguage(token.info),
        text: token.content.replace(/\n$/u, "")
      });
      continue;
    }

    if (token.type === "hr") {
      blocks.push({ html: "——", kind: "paragraph", text: "——" });
    }
  }

  return blocks.filter((block) => block.kind === "code" || block.kind === "list" || block.text.trim());
}

function collectListItems(tokens: Token[], start: number, end: number): RichText[] {
  const items: RichText[] = [];
  let itemStart = -1;
  let itemLevel = -1;

  for (let index = start; index < end; index += 1) {
    const token = tokens[index];
    if (token.type === "list_item_open" && itemStart === -1) {
      itemStart = index + 1;
      itemLevel = token.level;
      continue;
    }
    if (token.type === "list_item_close" && itemStart !== -1 && token.level === itemLevel) {
      const rich = collectInlineRange(tokens, itemStart, index);
      if (rich.text.trim()) items.push(rich);
      itemStart = -1;
      itemLevel = -1;
    }
  }

  return items;
}

function collectInlineRange(tokens: Token[], start: number, end: number): RichText {
  const parts: RichText[] = [];
  for (let index = start; index < end; index += 1) {
    if (tokens[index].type === "inline") parts.push(renderInline(tokens[index]));
  }
  return {
    html: parts.map((part) => part.html).join("<br>"),
    text: parts.map((part) => part.text).join("\n")
  };
}

function renderInline(token: Token): RichText {
  return {
    html: markdown.renderer.renderInline(token.children ?? [], markdown.options, {}),
    text: inlineText(token.children ?? [])
  };
}

function inlineText(tokens: Token[]): string {
  let result = "";
  for (const token of tokens) {
    if (token.type === "image") {
      result += `【插入图片：${token.content || fileNameFromSource(token.attrGet("src") ?? "") || "图片"}】`;
    } else if (token.children) {
      result += inlineText(token.children);
    } else if (token.type === "text" || token.type === "code_inline") {
      result += token.content;
    } else if (token.type === "softbreak" || token.type === "hardbreak") {
      result += "\n";
    }
  }
  return result;
}

function findMatchingClose(
  tokens: Token[],
  start: number,
  openType: string,
  closeType: string
): number {
  let depth = 0;
  for (let index = start; index < tokens.length; index += 1) {
    if (tokens[index].type === openType) depth += 1;
    if (tokens[index].type === closeType) depth -= 1;
    if (depth === 0) return index;
  }
  return tokens.length - 1;
}

function normalizeLanguage(info: string): string {
  const language = info.trim().split(/\s+/u)[0]?.toLowerCase() || "text";
  const aliases: Record<string, string> = {
    js: "javascript",
    md: "markdown",
    plain: "text",
    py: "python",
    sh: "bash",
    shell: "bash",
    ts: "typescript",
    txt: "text",
    zsh: "bash"
  };
  return (aliases[language] ?? language).replace(/[^a-z0-9_+#.-]/gu, "") || "text";
}

function fileNameFromSource(source: string): string {
  const clean = source.split(/[?#]/u)[0] ?? source;
  return clean.split("/").pop() ?? clean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;")
    .replace(/'/gu, "&#039;");
}
