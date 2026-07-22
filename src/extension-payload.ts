export const EXTENSION_PAYLOAD_PREFIX = "XAP_EXTENSION_V2\n";
export const LEGACY_EXTENSION_PAYLOAD_PREFIX = "XAP_EXTENSION_V1\n";

export const MAX_EXTENSION_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_EXTENSION_IMAGES_BYTES = 20 * 1024 * 1024;

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp"
]);

export interface XArticlesExtensionImage {
  alt: string;
  base64: string;
  filename: string;
  id: string;
  mimeType: string;
}

export interface XArticlesExtensionPayloadV1 {
  markdown: string;
  title: string;
  version: 1;
}

export interface XArticlesExtensionPayloadV2 {
  images: XArticlesExtensionImage[];
  markdown: string;
  title: string;
  version: 2;
}

export type XArticlesExtensionPayload =
  | XArticlesExtensionPayloadV1
  | XArticlesExtensionPayloadV2;

export interface ExtensionPayloadInput {
  images?: XArticlesExtensionImage[];
  markdown: string;
  title: string;
}

export function serializeExtensionPayload(payload: ExtensionPayloadInput): string {
  const versioned: XArticlesExtensionPayloadV2 = {
    images: payload.images ?? [],
    markdown: payload.markdown,
    title: payload.title,
    version: 2
  };
  assertExtensionPayload(versioned);
  return `${EXTENSION_PAYLOAD_PREFIX}${JSON.stringify(versioned)}`;
}

export function parseExtensionPayload(value: string): XArticlesExtensionPayload {
  const prefix = payloadPrefix(value);
  if (!prefix) throw new Error("剪贴板中没有 X Articles 扩展数据");

  let parsed: unknown;
  try {
    parsed = JSON.parse(value.slice(prefix.length));
  } catch {
    throw new Error("X Articles 扩展数据已损坏");
  }

  try {
    assertExtensionPayload(parsed);
  } catch {
    throw new Error("X Articles 扩展数据版本不受支持");
  }
  return parsed;
}

export function isSupportedExtensionImageMimeType(mimeType: string): boolean {
  return SUPPORTED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase());
}

export function markdownWithImageMarkers(
  markdown: string,
  images: readonly Pick<XArticlesExtensionImage, "id">[]
): string {
  let index = 0;
  const result = markdown.replace(/【插入图片：[^】]*】/gu, (placeholder) => {
    const image = images[index];
    index += 1;
    return image ? `\n\n【XAP_IMAGE:${image.id}】\n\n` : placeholder;
  });
  if (index !== images.length) {
    throw new Error("正文中的图片位置与图片数据不一致，请重新打开预览后再复制");
  }
  return result.replace(/\n{3,}/gu, "\n\n").trim();
}

function payloadPrefix(value: string): string | undefined {
  if (value.startsWith(EXTENSION_PAYLOAD_PREFIX)) return EXTENSION_PAYLOAD_PREFIX;
  if (value.startsWith(LEGACY_EXTENSION_PAYLOAD_PREFIX)) return LEGACY_EXTENSION_PAYLOAD_PREFIX;
  return undefined;
}

function assertExtensionPayload(value: unknown): asserts value is XArticlesExtensionPayload {
  if (!value || typeof value !== "object") throw new Error("invalid payload");
  const candidate = value as Partial<XArticlesExtensionPayload>;
  if (!isValidArticle(candidate)) throw new Error("invalid article");
  if (candidate.version === 1) return;
  if (candidate.version !== 2 || !Array.isArray(candidate.images)) throw new Error("invalid version");

  let totalBytes = 0;
  const imageIds = new Set<string>();
  for (const image of candidate.images) {
    if (!isValidImage(image)) throw new Error("invalid image");
    if (imageIds.has(image.id)) throw new Error("duplicate image id");
    imageIds.add(image.id);
    totalBytes += decodedBase64Size(image.base64);
    if (totalBytes > MAX_EXTENSION_IMAGES_BYTES) throw new Error("images too large");
  }
}

function isValidArticle(value: Partial<XArticlesExtensionPayload>): boolean {
  return typeof value.title === "string"
    && value.title.trim().length > 0
    && value.title.length <= 200
    && typeof value.markdown === "string"
    && value.markdown.trim().length > 0
    && value.markdown.length <= 1_000_000;
}

function isValidImage(value: unknown): value is XArticlesExtensionImage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<XArticlesExtensionImage>;
  if (typeof candidate.id !== "string" || !/^image-[1-9]\d*$/u.test(candidate.id)) return false;
  if (typeof candidate.filename !== "string" || candidate.filename.trim().length === 0 || candidate.filename.length > 255) return false;
  if (typeof candidate.alt !== "string" || candidate.alt.length > 1_000) return false;
  if (typeof candidate.mimeType !== "string" || !isSupportedExtensionImageMimeType(candidate.mimeType)) return false;
  if (typeof candidate.base64 !== "string" || !isBase64(candidate.base64)) return false;
  return decodedBase64Size(candidate.base64) <= MAX_EXTENSION_IMAGE_BYTES;
}

function isBase64(value: string): boolean {
  return value.length > 0
    && value.length % 4 === 0
    && /^[A-Za-z0-9+/]*={0,2}$/u.test(value);
}

function decodedBase64Size(value: string): number {
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return (value.length / 4) * 3 - padding;
}
