import type { ArticleBlock, RichText } from "./markdown";
import type { EditorProbe, ImportResult } from "./messages";
import type { ImportPlan } from "./import-plan";

const SELECTORS = {
  body: '[data-testid="composer"]',
  codeBlock: '[data-testid="markdown-code-block"]',
  insertMenu: 'button[aria-label="添加媒体内容"], button[aria-label="Add media"]',
  orderedList: '[data-testid="btn-ol"]',
  quote: '[data-testid="btn-blockquote"]',
  title: 'textarea[placeholder="添加标题"], textarea[placeholder="Add a title"]',
  unorderedList: '[data-testid="btn-ul"]'
} as const;

const STYLE_LABELS = {
  body: ["正文", "Body"],
  heading: ["标题", "Heading"],
  subheading: ["副标题", "Subheading"]
} as const;

type BlockStyle = keyof typeof STYLE_LABELS;

type TextUnitKind =
  | "heading"
  | "ordered-list"
  | "paragraph"
  | "quote"
  | "subheading"
  | "unordered-list";

type EditorUnit =
  | ({ kind: TextUnitKind } & RichText)
  | { kind: "code"; language: string; text: string };

export function probeEditor(): EditorProbe {
  const title = requireElement<HTMLTextAreaElement>(SELECTORS.title, "没有找到 X Articles 标题输入框");
  const body = requireElement<HTMLElement>(SELECTORS.body, "没有找到 X Articles 正文编辑器");
  const titleCharacters = title.value.trim().length;
  const bodyCharacters = editorText(body).length;
  const hasCodeBlock = Boolean(body.querySelector(SELECTORS.codeBlock));
  return {
    blank: titleCharacters === 0 && bodyCharacters === 0 && !hasCodeBlock,
    bodyCharacters,
    titleCharacters
  };
}

export async function importIntoEditor(plan: ImportPlan): Promise<ImportResult> {
  const probe = probeEditor();
  if (!probe.blank) {
    throw new Error("当前草稿已有标题或正文。为防止覆盖，扩展只允许导入空白草稿");
  }

  validateRequiredControls(plan.blocks);
  const title = requireElement<HTMLTextAreaElement>(SELECTORS.title, "没有找到 X Articles 标题输入框");
  const body = requireElement<HTMLElement>(SELECTORS.body, "没有找到 X Articles 正文编辑器");

  setNativeValue(title, plan.title);
  await pause();

  const units = flattenBlocks(plan.blocks);
  await insertUnits(body, units);

  return {
    importedBlocks: plan.blocks.length,
    warnings: plan.warnings
  };
}

function validateRequiredControls(blocks: ArticleBlock[]): void {
  const needsStyle = blocks.some((block) => block.kind === "heading" || block.kind === "subheading");
  if (needsStyle && !findStyleButton()) throw new Error("X 编辑器缺少正文样式菜单，页面结构可能已经更新");
  if (blocks.some((block) => block.kind === "quote")) {
    requireElement(SELECTORS.quote, "X 编辑器缺少引用按钮，页面结构可能已经更新");
  }
  if (blocks.some((block) => block.kind === "list" && block.ordered)) {
    requireElement(SELECTORS.orderedList, "X 编辑器缺少有序列表按钮，页面结构可能已经更新");
  }
  if (blocks.some((block) => block.kind === "list" && !block.ordered)) {
    requireElement(SELECTORS.unorderedList, "X 编辑器缺少无序列表按钮，页面结构可能已经更新");
  }
  if (blocks.some((block) => block.kind === "code")) {
    requireElement(SELECTORS.insertMenu, "X 编辑器缺少插入菜单，页面结构可能已经更新");
  }
}

function flattenBlocks(blocks: ArticleBlock[]): EditorUnit[] {
  const units: EditorUnit[] = [];
  for (const block of blocks) {
    if (block.kind === "code") {
      units.push(block);
    } else if (block.kind === "list") {
      for (const item of block.items) {
        units.push({
          ...normalizeRichText(item),
          kind: block.ordered ? "ordered-list" : "unordered-list"
        });
      }
    } else {
      units.push({ ...normalizeRichText(block), kind: block.kind });
    }
  }
  return units;
}

function normalizeRichText(rich: RichText): RichText {
  return {
    html: rich.html.replace(/<br\s*\/?>/giu, " "),
    text: rich.text.replace(/\s*\n\s*/gu, " ").trim()
  };
}

function isTextUnit(unit: EditorUnit): unit is EditorUnit & { kind: TextUnitKind } {
  return unit.kind !== "code";
}

async function insertUnits(body: HTMLElement, units: EditorUnit[]): Promise<void> {
  let activeToggle: "ordered-list" | "quote" | "unordered-list" | undefined;

  for (const unit of units) {
    if (!isTextUnit(unit)) {
      activeToggle = await prepareTextKind(body, "paragraph", activeToggle);
      await insertCodeBlock(body, unit.text);
      continue;
    }
    activeToggle = await prepareTextKind(body, unit.kind, activeToggle);
    await pasteTextUnit(body, unit);
    if (unit.kind === "ordered-list" || unit.kind === "unordered-list") {
      activeToggle = undefined;
    }
  }
}

async function prepareTextKind(
  body: HTMLElement,
  kind: TextUnitKind,
  activeToggle: "ordered-list" | "quote" | "unordered-list" | undefined
): Promise<typeof activeToggle> {
  focusEditorEnd(body);
  const nextToggle = toggleForKind(kind);
  if (activeToggle && activeToggle !== nextToggle) {
    await toggleControl(selectorForToggle(activeToggle));
    activeToggle = undefined;
  }

  if (nextToggle && activeToggle !== nextToggle) {
    await setBlockStyle("body");
    await toggleControl(selectorForToggle(nextToggle));
    return nextToggle;
  }

  if (!nextToggle) await setBlockStyle(styleForKind(kind));
  return activeToggle;
}

function toggleForKind(
  kind: TextUnitKind
): "ordered-list" | "quote" | "unordered-list" | undefined {
  if (kind === "ordered-list" || kind === "quote" || kind === "unordered-list") return kind;
  return undefined;
}

function selectorForToggle(
  kind: "ordered-list" | "quote" | "unordered-list"
): string {
  if (kind === "ordered-list") return SELECTORS.orderedList;
  if (kind === "unordered-list") return SELECTORS.unorderedList;
  return SELECTORS.quote;
}

function styleForKind(kind: TextUnitKind): BlockStyle {
  if (kind === "heading" || kind === "subheading") return kind;
  return "body";
}

async function pasteTextUnit(
  body: HTMLElement,
  unit: EditorUnit & { kind: TextUnitKind }
): Promise<void> {
  focusEditorEnd(body);
  const before = editorText(body).length;
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/html", unit.html);
  clipboardData.setData("text/plain", unit.text);
  body.dispatchEvent(new ClipboardEvent("paste", {
    bubbles: true,
    cancelable: true,
    clipboardData
  }));
  await waitForCondition(
    () => editorText(body).length >= before + unit.text.length,
    1_500,
    `X 编辑器没有接收正文：${unit.text.slice(0, 30)}`
  );

  const lineBreak = new DataTransfer();
  lineBreak.setData("text/plain", "\n");
  body.dispatchEvent(new ClipboardEvent("paste", {
    bubbles: true,
    cancelable: true,
    clipboardData: lineBreak
  }));
  await pause(120);
}

async function insertCodeBlock(body: HTMLElement, code: string): Promise<void> {
  const insertMenu = requireElement<HTMLButtonElement>(SELECTORS.insertMenu, "没有找到 X 插入菜单");
  insertMenu.click();
  const codeItem = await waitForText(["代码", "Code"], 2_000);
  codeItem.click();

  const dialog = await waitForElement<HTMLElement>('[role="dialog"]', 2_000);
  const textarea = dialog.querySelector<HTMLTextAreaElement>("textarea");
  if (!textarea) throw new Error("X 代码对话框缺少代码输入框");

  try {
    setNativeValue(textarea, code);
    const submit = findTextElement(["插入", "Insert"], dialog);
    if (!submit) throw new Error("X 代码对话框缺少插入按钮");
    submit.click();
    await waitForCondition(() => !document.contains(dialog), 3_000, "X 代码块插入没有完成");
  } catch (error) {
    closeDialog(dialog);
    throw error;
  }
  focusEditorEnd(body);
  await pause();
}

async function setBlockStyle(style: BlockStyle): Promise<void> {
  const button = findStyleButton();
  if (!button) {
    if (style === "body") return;
    throw new Error("没有找到 X 正文样式菜单");
  }

  const currentLabel = button.textContent?.trim() ?? "";
  if ((STYLE_LABELS[style] as readonly string[]).includes(currentLabel)) return;
  button.click();
  const item = await waitForText([...STYLE_LABELS[style]], 1_500);
  item.click();
  await pause();
}

function findStyleButton(): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => {
    const text = button.textContent?.trim() ?? "";
    return Object.values(STYLE_LABELS).some((labels) => (labels as readonly string[]).includes(text));
  });
}

async function toggleControl(selector: string): Promise<void> {
  requireElement<HTMLButtonElement>(selector, "X 编辑器格式按钮不可用").click();
  await pause();
}

function focusEditorEnd(body: HTMLElement): void {
  body.focus();
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(body);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function editorText(body: HTMLElement): string {
  return (body.innerText || body.textContent || "").replace(/\u200B/gu, "").trim();
}

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const prototype = element instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (!setter) throw new Error("浏览器无法写入 X 输入框");
  setter.call(element, value);
  element.dispatchEvent(new InputEvent("input", { bubbles: true, data: value, inputType: "insertText" }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function closeDialog(dialog: HTMLElement): void {
  if (!document.contains(dialog)) return;
  const close = dialog.querySelector<HTMLButtonElement>(
    'button[aria-label="关闭"], button[aria-label="Close"]'
  );
  close?.click();
}

async function waitForText(labels: string[], timeout: number): Promise<HTMLElement> {
  return waitForValue(
    () => findTextElement(labels),
    timeout,
    `没有找到 X 控件：${labels.join(" / ")}`
  );
}

function findTextElement(
  labels: string[],
  root: ParentNode = document
): HTMLElement | undefined {
  const candidates = root.querySelectorAll<HTMLElement>(
    'button, [role="menuitem"], [role="option"], [role="button"], [tabindex="0"]'
  );
  return [...candidates].find((candidate) => {
    return labels.some((label) => candidate.textContent?.trim().toLowerCase() === label.toLowerCase());
  });
}

async function waitForElement<T extends Element>(selector: string, timeout: number): Promise<T> {
  return waitForValue(
    () => document.querySelector<T>(selector) ?? undefined,
    timeout,
    `等待 X 页面元素超时：${selector}`
  );
}

async function waitForCondition(
  condition: () => boolean,
  timeout: number,
  message: string
): Promise<void> {
  await waitForValue(() => condition() ? true : undefined, timeout, message);
}

async function waitForValue<T>(
  read: () => T | undefined,
  timeout: number,
  message: string
): Promise<T> {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = read();
    if (value !== undefined) return value;
    await pause(50);
  }
  throw new Error(message);
}

function requireElement<T extends Element>(selector: string, message: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(message);
  return element;
}

function pause(milliseconds = 80): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}
