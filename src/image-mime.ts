export function inferImageMimeType(contentType: string | undefined, source: string): string {
  const normalized = contentType?.split(";")[0].trim().toLowerCase();
  if (normalized?.startsWith("image/")) return normalized;
  return mimeTypeForPath(source);
}

export function mimeTypeForPath(source: string): string {
  const path = pathWithoutQuery(source).toLowerCase();
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  if (path.endsWith(".webp")) return "image/webp";
  if (path.endsWith(".gif")) return "image/gif";
  if (path.endsWith(".svg")) return "image/svg+xml";
  if (path.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

function pathWithoutQuery(source: string): string {
  try {
    return new URL(source).pathname;
  } catch {
    return source.split(/[?#]/u)[0];
  }
}
