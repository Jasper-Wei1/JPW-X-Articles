export type WarningKind =
  | "block-format"
  | "callout"
  | "code"
  | "footnote"
  | "image"
  | "math"
  | "table";

export interface ArticleWarning {
  kind: WarningKind;
  message: string;
}

export interface ResolvedImage {
  filename: string;
  localPath?: string;
  remote?: boolean;
  source: string;
  url: string;
}

export interface ArticleImage extends ResolvedImage {
  alt: string;
  id: string;
}

export interface ArticleCodeBlock {
  content: string;
  id: string;
  language: string;
}

export interface ArticleDocument {
  clipboardHtml: string;
  clipboardHtmlBasic: string;
  clipboardText: string;
  codeBlocks: ArticleCodeBlock[];
  images: ArticleImage[];
  previewHtml: string;
  title: string;
  warnings: ArticleWarning[];
}

export interface ConvertArticleOptions {
  bodyMarkdown: string;
  fileName: string;
  fullMarkdown: string;
  resolveImage?: (source: string) => ResolvedImage | undefined;
  stripTitleFromBody?: boolean;
}
