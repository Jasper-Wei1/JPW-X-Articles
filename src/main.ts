import { EditorView } from "@codemirror/view";
import {
  ItemView,
  MarkdownView,
  Notice,
  Plugin,
  TFile,
  WorkspaceLeaf,
  debounce,
  requestUrl,
  setIcon
} from "obsidian";

import { writeImageBlobClipboard, writeRichClipboard, writeTextClipboard } from "./clipboard";
import { convertArticle, findFirstH1Line } from "./converter";
import { inferImageMimeType, mimeTypeForPath } from "./image-mime";
import {
  isSupportedExtensionImageMimeType,
  markdownWithImageMarkers,
  serializeExtensionPayload,
  type XArticlesExtensionImage
} from "./extension-payload";
import type { ArticleDocument, ArticleImage, ResolvedImage } from "./types";
import { VALIDATION_SAMPLE_MARKDOWN } from "./validation-sample";

const VIEW_TYPE = "x-articles-preview";
const VIEW_NAME = "X Articles Preview";

export default class XArticlesPreviewPlugin extends Plugin {
  private lastMarkdownView: MarkdownView | null = null;
  private previewView: XArticlesPreviewView | null = null;
  private readonly scheduleRefresh = debounce(() => {
    void this.previewView?.refresh();
  }, 300);

  async onload(): Promise<void> {
    this.registerView(VIEW_TYPE, (leaf) => {
      this.previewView = new XArticlesPreviewView(leaf, this);
      return this.previewView;
    });

    this.addRibbonIcon("panel-right-open", "打开 X Articles 预览", () => {
      void this.openPreview();
    });

    this.addCommand({
      id: "open-x-articles-preview",
      name: "打开 X Articles 预览",
      callback: () => void this.openPreview()
    });
    this.addCommand({
      id: "copy-x-articles-body-markdown-test",
      name: "兼容性测试：复制验收样例（仅 Markdown）",
      callback: () => void this.copyValidationSample("markdown")
    });
    this.addCommand({
      id: "copy-x-articles-body-basic-html-test",
      name: "兼容性测试：复制验收样例（基础 HTML）",
      callback: () => void this.copyValidationSample("basic")
    });
    this.addCommand({
      id: "copy-x-articles-body-enhanced-html-test",
      name: "兼容性测试：复制验收样例（增强 HTML）",
      callback: () => void this.copyValidationSample("enhanced")
    });
    this.addCommand({
      id: "copy-x-articles-extension-test",
      name: "兼容性测试：复制验收样例（Chrome 扩展）",
      callback: () => void this.copyValidationSample("extension")
    });

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf?.view instanceof MarkdownView) this.lastMarkdownView = leaf.view;
        this.scheduleRefresh();
      })
    );
    this.registerEvent(this.app.workspace.on("file-open", () => this.scheduleRefresh()));
    this.registerEvent(this.app.workspace.on("editor-change", () => this.scheduleRefresh()));
    this.registerEvent(this.app.vault.on("modify", () => this.scheduleRefresh()));
    this.registerEditorExtension(
      EditorView.updateListener.of((update) => {
        if (update.docChanged || update.selectionSet) this.scheduleRefresh();
      })
    );

    this.app.workspace.onLayoutReady(() => {
      const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (activeView) this.lastMarkdownView = activeView;
    });
  }

  onunload(): void {
    this.previewView = null;
  }

  async openPreview(): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing ?? this.app.workspace.getRightLeaf(false);
    if (!leaf) {
      new Notice("无法创建 X Articles 预览面板");
      return;
    }
    if (!existing) await leaf.setViewState({ active: true, type: VIEW_TYPE });
    await this.app.workspace.revealLeaf(leaf);
    await this.previewView?.refresh();
  }

  buildCurrentDocument(): ArticleDocument | null {
    const currentView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (currentView) this.lastMarkdownView = currentView;
    const markdownView = currentView ?? this.lastMarkdownView;
    const file = markdownView?.file;
    if (!markdownView || !file) return null;

    const fullMarkdown = markdownView.editor.getValue();
    const selection = markdownView.editor.getSelection();
    const hasSelection = Boolean(selection.trim());
    const titleLine = findFirstH1Line(fullMarkdown);
    const selectionFrom = markdownView.editor.getCursor("from");
    const selectionTo = markdownView.editor.getCursor("to");
    const selectionIncludesTitle = titleLine !== undefined
      && selectionFrom.line <= titleLine
      && selectionTo.line >= titleLine;
    return convertArticle({
      bodyMarkdown: hasSelection ? selection : fullMarkdown,
      fileName: file.name,
      fullMarkdown,
      resolveImage: (source) => this.resolveImage(source, file),
      stripTitleFromBody: !hasSelection || selectionIncludesTitle
    });
  }

  async copyImage(image: ArticleImage): Promise<void> {
    const { data, mimeType } = await this.readImage(image);
    await writeImageBlobClipboard(new Blob([data], { type: mimeType }));
  }

  private async copyValidationSample(
    mode: "basic" | "enhanced" | "extension" | "markdown"
  ): Promise<void> {
    const document = convertArticle({
      bodyMarkdown: VALIDATION_SAMPLE_MARKDOWN,
      fileName: "X Articles Preview 验收测试.md",
      fullMarkdown: VALIDATION_SAMPLE_MARKDOWN
    });

    try {
      if (mode === "extension") {
        await writeTextClipboard(serializeExtensionPayload({
          markdown: document.clipboardText,
          title: document.title
        }));
      } else if (mode === "markdown") {
        await writeTextClipboard(document.clipboardText);
      } else {
        const html = mode === "basic" ? document.clipboardHtmlBasic : document.clipboardHtml;
        await writeRichClipboard(html, document.clipboardText);
      }
      const label = mode === "extension"
        ? "Chrome 扩展"
        : mode === "markdown"
          ? "纯 Markdown"
          : mode === "basic"
            ? "基础 HTML"
            : "增强 HTML";
      new Notice(`已复制${label}测试正文`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(`复制失败：${message}`);
    }
  }

  private resolveImage(source: string, sourceFile: TFile): ResolvedImage | undefined {
    if (/^https?:\/\//iu.test(source)) {
      return {
        filename: fileNameFromPath(source),
        remote: true,
        source,
        url: source
      };
    }

    const decodedSource = decodeURIComponentSafely(source);
    const target = this.app.metadataCache.getFirstLinkpathDest(decodedSource, sourceFile.path);
    if (!target) return undefined;
    return {
      filename: target.name,
      localPath: target.path,
      source: decodedSource,
      url: this.app.vault.getResourcePath(target)
    };
  }

  async buildExtensionPayload(document: ArticleDocument): Promise<string> {
    const images = await Promise.all(document.images.map((image) => this.encodeImage(image)));
    return serializeExtensionPayload({
      images,
      markdown: markdownWithImageMarkers(document.clipboardText, images),
      title: document.title
    });
  }

  private async encodeImage(image: ArticleImage): Promise<XArticlesExtensionImage> {
    const { data, mimeType } = await this.readImage(image);
    if (!isSupportedExtensionImageMimeType(mimeType)) {
      throw new Error(`图片“${image.filename}”格式为 ${mimeType}，X 导入仅支持 PNG、JPEG、GIF 和 WebP`);
    }
    return {
      alt: image.alt,
      base64: arrayBufferToBase64(data),
      filename: image.filename,
      id: image.id,
      mimeType
    };
  }

  private async readImage(image: ArticleImage): Promise<{ data: ArrayBuffer; mimeType: string }> {
    if (image.localPath) {
      const file = this.app.vault.getAbstractFileByPath(image.localPath);
      if (!(file instanceof TFile)) throw new Error(`找不到本地图片：${image.filename}`);
      return {
        data: await this.app.vault.readBinary(file),
        mimeType: mimeTypeForPath(file.name)
      };
    }

    if (image.remote) {
      const response = await requestUrl({ url: image.url });
      return {
        data: response.arrayBuffer,
        mimeType: inferImageMimeType(response.headers["content-type"], image.url)
      };
    }

    throw new Error(`无法读取图片：${image.filename}`);
  }
}

class XArticlesPreviewView extends ItemView {
  constructor(leaf: WorkspaceLeaf, private readonly plugin: XArticlesPreviewPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return VIEW_NAME;
  }

  getIcon(): string {
    return "file-text";
  }

  async onOpen(): Promise<void> {
    this.containerEl.addClass("xap-view");
    await this.refresh();
  }

  async refresh(): Promise<void> {
    const previousScroll = this.contentEl.scrollTop;
    const currentDocument = this.plugin.buildCurrentDocument();
    this.contentEl.empty();

    if (!currentDocument) {
      this.renderEmptyState();
      return;
    }

    this.renderToolbar(currentDocument);
    this.renderWarnings(currentDocument);
    this.renderArticle(currentDocument);
    this.attachInteractiveControls(currentDocument);
    this.contentEl.scrollTop = previousScroll;
  }

  private renderEmptyState(): void {
    const empty = this.contentEl.createDiv({ cls: "xap-empty" });
    setIcon(empty.createDiv({ cls: "xap-empty-icon" }), "file-text");
    empty.createEl("p", { text: "打开一篇 Markdown 笔记后，这里会显示 X Articles 预览。" });
  }

  private renderToolbar(document: ArticleDocument): void {
    const toolbar = this.contentEl.createDiv({ cls: "xap-toolbar" });
    const titleButton = toolbar.createEl("button", {
      text: "复制标题",
      attr: { "aria-label": "复制 X Articles 标题", title: "复制标题" }
    });
    setIcon(titleButton.createSpan({ cls: "xap-button-icon" }), "copy");
    titleButton.addEventListener("click", () => {
      void writeTextClipboard(document.title)
        .then(() => new Notice("标题已复制"))
        .catch((error: unknown) => this.showCopyError(error));
    });

    const bodyButton = toolbar.createEl("button", {
      text: "复制正文",
      attr: { "aria-label": "复制 X Articles 富文本正文", title: "复制正文" }
    });
    setIcon(bodyButton.createSpan({ cls: "xap-button-icon" }), "copy");
    bodyButton.addEventListener("click", () => {
      void writeRichClipboard(document.clipboardHtmlBasic, document.clipboardText)
        .then(() => new Notice("富文本正文已复制"))
        .catch((error: unknown) => this.showCopyError(error));
    });

    const extensionButton = toolbar.createEl("button", {
      cls: "mod-cta",
      text: "复制到扩展",
      attr: {
        "aria-label": "复制到 X Articles Chrome 扩展",
        title: "复制到 Chrome 扩展"
      }
    });
    setIcon(extensionButton.createSpan({ cls: "xap-button-icon" }), "puzzle");
    extensionButton.addEventListener("click", () => {
      void this.plugin.buildExtensionPayload(document)
        .then((payload) => writeTextClipboard(payload))
        .then(() => new Notice(document.images.length > 0
          ? `文章和 ${document.images.length} 张图片已复制到 Chrome 扩展`
          : "文章已复制到 Chrome 扩展"))
        .catch((error: unknown) => this.showCopyError(error));
    });
  }

  private renderWarnings(document: ArticleDocument): void {
    if (document.warnings.length === 0) return;
    const warnings = this.contentEl.createEl("section", { cls: "xap-warnings" });
    const heading = warnings.createDiv({ cls: "xap-warning-heading" });
    setIcon(heading.createSpan(), "triangle-alert");
    heading.createSpan({ text: "发布前检查" });
    const list = warnings.createEl("ul");
    for (const warning of document.warnings) list.createEl("li", { text: warning.message });
  }

  private renderArticle(document: ArticleDocument): void {
    const article = this.contentEl.createEl("article", { cls: "xap-article" });
    article.createEl("h1", { text: document.title });
    const body = article.createDiv({ cls: "xap-article-body" });
    body.innerHTML = document.previewHtml;
  }

  private attachInteractiveControls(document: ArticleDocument): void {
    for (const button of this.contentEl.querySelectorAll<HTMLButtonElement>("[data-copy-code]")) {
      setIcon(button, "copy");
      button.addEventListener("click", () => {
        const block = document.codeBlocks.find((item) => item.id === button.dataset.copyCode);
        if (!block) return;
        void writeTextClipboard(block.content)
          .then(() => new Notice("代码块已复制"))
          .catch((error: unknown) => this.showCopyError(error));
      });
    }

    for (const button of this.contentEl.querySelectorAll<HTMLButtonElement>("[data-copy-image]")) {
      setIcon(button, "copy");
      button.addEventListener("click", () => {
        const image = document.images.find((item) => item.id === button.dataset.copyImage);
        if (!image) return;
        void this.plugin.copyImage(image)
          .then(() => new Notice("图片已复制"))
          .catch((error: unknown) => this.showCopyError(error));
      });
    }
  }

  private showCopyError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    new Notice(`复制失败：${message}`);
  }
}

function decodeURIComponentSafely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function fileNameFromPath(value: string): string {
  try {
    const pathname = new URL(value).pathname;
    return decodeURIComponent(pathname.split("/").pop() || "image");
  } catch {
    return value.split("/").pop() || "image";
  }
}

function arrayBufferToBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  const chunkSize = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}
