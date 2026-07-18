import { parseExtensionPayload, type XArticlesExtensionPayload } from "../../src/extension-payload";
import { buildImportPlan, summarizePlan } from "./import-plan";
import type { EditorProbe, ImportResult, XapRequest, XapResponse } from "./messages";

const articleTitle = requireElement<HTMLElement>("article-title");
const articleMeta = requireElement<HTMLElement>("article-meta");
const importButton = requireElement<HTMLButtonElement>("import-button");
const pasteFallback = requireElement<HTMLTextAreaElement>("paste-fallback");
const refreshButton = requireElement<HTMLButtonElement>("refresh-button");
const status = requireElement<HTMLElement>("status");

let currentPayload: XArticlesExtensionPayload | undefined;

refreshButton.addEventListener("click", () => {
  window.focus();
  void refresh();
});
importButton.addEventListener("click", () => void runImport());
pasteFallback.addEventListener("input", () => {
  if (!pasteFallback.value.trim()) return;
  void loadPayload(pasteFallback.value).catch((error: unknown) => {
    importButton.disabled = true;
    setStatus(errorMessage(error), "error");
  });
});

void refreshWhenFocused();

async function refreshWhenFocused(): Promise<void> {
  await waitForDocumentFocus();
  await refresh();
}

async function refresh(): Promise<void> {
  currentPayload = undefined;
  importButton.disabled = true;
  setStatus("正在读取 Obsidian 复制的文章", "neutral");

  try {
    await waitForDocumentFocus();
    await loadPayload(await navigator.clipboard.readText());
  } catch (error) {
    renderMissingPayloadState();
    if (isClipboardFocusError(error)) {
      pasteFallback.hidden = false;
      pasteFallback.focus();
      setStatus("Chrome 暂时无法自动读取剪贴板，请在下方按 Command+V", "error");
    } else {
      setStatus(errorMessage(error), "error");
    }
  }
}

function renderMissingPayloadState(): void {
  if (currentPayload) return;
  articleTitle.textContent = "未找到可导入文章";
  articleMeta.textContent = "请先在 Obsidian 点击“复制到扩展”";
}

async function loadPayload(value: string): Promise<void> {
  const payload = parseExtensionPayload(value);
  const plan = buildImportPlan(payload);
  currentPayload = payload;
  articleTitle.textContent = plan.title;
  articleMeta.textContent = summarizePlan(plan);

  const probe = await sendToActiveTab<EditorProbe>({ type: "xap:probe" });
  if (!probe.blank) {
    throw new Error(`当前草稿已有内容（标题 ${probe.titleCharacters} 字，正文 ${probe.bodyCharacters} 字）`);
  }
  pasteFallback.hidden = true;
  pasteFallback.value = "";
  importButton.disabled = false;
  setStatus("当前是空白 X Articles 草稿，可以导入", "success");
}

async function runImport(): Promise<void> {
  if (!currentPayload) return;
  importButton.disabled = true;
  refreshButton.disabled = true;
  setStatus("正在调用 X 原生编辑器控件，请保持页面打开", "neutral");

  try {
    const result = await sendToActiveTab<ImportResult>({
      payload: currentPayload,
      type: "xap:import"
    });
    const warning = result.warnings.length > 0 ? `；${result.warnings.join("；")}` : "";
    setStatus(`已导入 ${result.importedBlocks} 个内容块${warning}`, "success");
  } catch (error) {
    setStatus(`导入停止：${errorMessage(error)}`, "error");
    refreshButton.disabled = false;
  }
}

async function sendToActiveTab<T>(message: XapRequest): Promise<T> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith("https://x.com/compose/articles/edit/")) {
    throw new Error("请先打开一个 X Articles 编辑草稿页面");
  }

  let response: XapResponse | undefined;
  try {
    response = await chrome.tabs.sendMessage(tab.id, message) as XapResponse | undefined;
  } catch {
    throw new Error("扩展尚未连接到此页面，请刷新 X 草稿后重试");
  }
  if (!response) throw new Error("X 页面没有返回结果");
  if (!response.ok) throw new Error(response.error);
  return response.data as T;
}

function setStatus(message: string, kind: "error" | "neutral" | "success"): void {
  status.textContent = message;
  status.dataset.kind = kind;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isClipboardFocusError(error: unknown): boolean {
  const message = errorMessage(error).toLowerCase();
  return message.includes("document is not focused")
    || message.includes("notallowederror")
    || message.includes("permission denied");
}

function waitForDocumentFocus(): Promise<void> {
  if (document.hasFocus()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new DOMException("Document is not focused", "NotAllowedError"));
    }, 750);
    window.addEventListener("focus", () => {
      window.clearTimeout(timeout);
      resolve();
    }, { once: true });
  });
}

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`扩展界面缺少元素：${id}`);
  return element as T;
}
