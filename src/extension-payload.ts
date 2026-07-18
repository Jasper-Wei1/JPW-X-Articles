export const EXTENSION_PAYLOAD_PREFIX = "XAP_EXTENSION_V1\n";

export interface XArticlesExtensionPayload {
  markdown: string;
  title: string;
  version: 1;
}

export function serializeExtensionPayload(
  payload: Omit<XArticlesExtensionPayload, "version">
): string {
  return `${EXTENSION_PAYLOAD_PREFIX}${JSON.stringify({
    markdown: payload.markdown,
    title: payload.title,
    version: 1
  } satisfies XArticlesExtensionPayload)}`;
}

export function parseExtensionPayload(value: string): XArticlesExtensionPayload {
  if (!value.startsWith(EXTENSION_PAYLOAD_PREFIX)) {
    throw new Error("剪贴板中没有 X Articles 扩展数据");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value.slice(EXTENSION_PAYLOAD_PREFIX.length));
  } catch {
    throw new Error("X Articles 扩展数据已损坏");
  }

  if (!isExtensionPayload(parsed)) {
    throw new Error("X Articles 扩展数据版本不受支持");
  }
  return parsed;
}

function isExtensionPayload(value: unknown): value is XArticlesExtensionPayload {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<XArticlesExtensionPayload>;
  return candidate.version === 1
    && typeof candidate.title === "string"
    && candidate.title.trim().length > 0
    && candidate.title.length <= 200
    && typeof candidate.markdown === "string"
    && candidate.markdown.trim().length > 0
    && candidate.markdown.length <= 1_000_000;
}
