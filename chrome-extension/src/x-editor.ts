import type { XArticlesExtensionImage } from "../../src/extension-payload";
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
  | { kind: "code"; language: string; text: string }
  | { image: XArticlesExtensionImage; kind: "image" }
  | { columns: number; kind: "table"; markdown: string; rows: number; text: string };

export function probeEditor(): EditorProbe {
  const title = requireElement<HTMLTextAreaElement>(SELECTORS.title, "没有找到 X Articles 标题输入框");
  const body = requireElement<HTMLElement>(SELECTORS.body, "没有找到 X Articles 正文编辑器");
  const titleCharacters = title.value.trim().length;
  const bodyCharacters = editorText(body).length;
  const hasNativeBlock = Boolean(body.querySelector(`${SELECTORS.codeBlock}, table`));
  return {
    blank: titleCharacters === 0 && bodyCharacters === 0 && !hasNativeBlock,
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
  if (blocks.some((block) => block.kind === "table")) {
    requireElement(SELECTORS.insertMenu, "X 编辑器缺少插入菜单，页面结构可能已经更新");
  }
  if (blocks.some((block) => block.kind === "image")) {
    requireElement(SELECTORS.body, "X 编辑器缺少正文图片粘贴区域，页面结构可能已经更新");
  }
  const oversizedTable = blocks.find((block) =>
    block.kind === "table" && (block.rows > 10 || block.columns > 10)
  );
  if (oversizedTable?.kind === "table") {
    throw new Error(`X 原生表格最多支持 10 x 10，当前表格为 ${oversizedTable.rows} x ${oversizedTable.columns}`);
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
    } else if (block.kind === "table") {
      units.push({
        columns: block.columns,
        kind: "table",
        markdown: block.markdown,
        rows: block.rows,
        text: block.text
      });
    } else if (block.kind === "image") {
      units.push(block);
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
  return unit.kind !== "code" && unit.kind !== "image" && unit.kind !== "table";
}

async function insertUnits(body: HTMLElement, units: EditorUnit[]): Promise<void> {
  let activeToggle: "ordered-list" | "quote" | "unordered-list" | undefined;

  for (const unit of units) {
    if (unit.kind === "code") {
      activeToggle = await prepareTextKind(body, "paragraph", activeToggle);
      await insertCodeBlock(body, unit.text);
      continue;
    }
    if (unit.kind === "table") {
      activeToggle = await prepareTextKind(body, "paragraph", activeToggle);
      await insertTableBlock(body, unit);
      continue;
    }
    if (unit.kind === "image") {
      activeToggle = await prepareTextKind(body, "paragraph", activeToggle);
      await insertImageBlock(body, unit.image);
      continue;
    }
    if (!isTextUnit(unit)) continue;
    activeToggle = await prepareTextKind(body, unit.kind, activeToggle);
    await pasteTextUnit(body, unit);
    if (unit.kind === "ordered-list" || unit.kind === "unordered-list") {
      activeToggle = undefined;
    }
  }
}

async function insertImageBlock(body: HTMLElement, image: XArticlesExtensionImage): Promise<void> {
  focusEditorEnd(body);
  const before = editorMediaCount(body);
  const bytes = base64ToBytes(image.base64);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const file = new File([buffer], image.filename, { type: image.mimeType });
  const clipboardData = new DataTransfer();
  clipboardData.items.add(file);
  body.dispatchEvent(new ClipboardEvent("paste", {
    bubbles: true,
    cancelable: true,
    clipboardData
  }));
  await waitForCondition(
    () => editorMediaCount(body) > before,
    8_000,
    `X 没有接收正文图片：${image.filename}`
  );
  // X keeps processing a newly pasted media block after its preview first appears.
  // Starting the next file paste too soon causes X to silently drop it.
  await pause(1_500);
  focusEditorEnd(body);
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
  const before = editorContentLength(body);
  const expected = contentLength(unit.text);
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/html", unit.html);
  clipboardData.setData("text/plain", unit.text);
  body.dispatchEvent(new ClipboardEvent("paste", {
    bubbles: true,
    cancelable: true,
    clipboardData
  }));
  await waitForCondition(
    () => editorContentLength(body) >= before + expected,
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

async function insertTableBlock(
  body: HTMLElement,
  table: Extract<EditorUnit, { kind: "table" }>
): Promise<void> {
  const before = body.querySelectorAll("table").length;
  const insertMenu = requireElement<HTMLButtonElement>(SELECTORS.insertMenu, "没有找到 X 插入菜单");
  insertMenu.click();
  const tableItem = await waitForText(["表格", "Table"], 2_000);
  tableItem.click();

  const sizeDialog = await waitForElement<HTMLElement>('[role="dialog"]', 2_000);
  const sizeButton = [...sizeDialog.querySelectorAll<HTMLButtonElement>("button")].find((button) => {
    const label = button.getAttribute("aria-label") ?? "";
    return new RegExp(`${table.rows}\\s*[x×]\\s*${table.columns}`, "iu").test(label);
  });
  if (!sizeButton) {
    closeDialog(sizeDialog);
    throw new Error(`X 表格尺寸选择器不支持 ${table.rows} x ${table.columns}`);
  }
  sizeButton.click();
  await waitForCondition(() => !document.contains(sizeDialog), 2_000, "X 表格尺寸选择没有完成");
  await waitForCondition(
    () => body.querySelectorAll("table").length === before + 1,
    2_000,
    "X 没有插入原生表格"
  );

  const tables = body.querySelectorAll("table");
  const insertedTable = tables[tables.length - 1];
  const tableBlock = insertedTable?.closest<HTMLElement>('[data-block="true"]');
  const editButton = findAriaLabelButton(["编辑块", "Edit block"], tableBlock ?? undefined);
  if (!editButton) throw new Error("X 原生表格缺少编辑按钮");
  editButton.click();

  const editorDialog = await waitForElement<HTMLElement>('[role="dialog"]', 2_000);
  const textarea = editorDialog.querySelector<HTMLTextAreaElement>("textarea");
  if (!textarea) throw new Error("X 表格对话框缺少 Markdown 输入框");
  try {
    setNativeValue(textarea, table.markdown);
    const update = findTextElement(["更新", "Update"], editorDialog);
    if (!update) throw new Error("X 表格对话框缺少更新按钮");
    update.click();
    await waitForCondition(() => !document.contains(editorDialog), 3_000, "X 表格更新没有完成");
    await waitForCondition(() => {
      const currentTables = body.querySelectorAll("table");
      const current = currentTables[currentTables.length - 1];
      return Boolean(current && contentLength(editorText(current as HTMLElement)) >= contentLength(table.text));
    }, 2_000, "X 原生表格内容不完整");
  } catch (error) {
    closeDialog(editorDialog);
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

function editorContentLength(body: HTMLElement): number {
  return contentLength(editorText(body));
}

function editorMediaCount(body: HTMLElement): number {
  return body.querySelectorAll("img, video").length;
}

function contentLength(value: string): number {
  return value.replace(/\s/gu, "").length;
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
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

function findAriaLabelButton(
  labels: string[],
  root: ParentNode = document
): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>("button")].find((button) => {
    const label = button.getAttribute("aria-label")?.trim().toLowerCase() ?? "";
    return labels.some((candidate) => candidate.toLowerCase() === label);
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
