export async function writeTextClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Electron permissions can reject the modern API while execCommand still works.
    }
  }

  writeClipboardWithCopyEvent(undefined, text);
}

export async function writeRichClipboard(html: string, text: string): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" })
        })
      ]);
      return;
    } catch {
      // Electron permissions can reject the modern API while execCommand still works.
    }
  }

  writeClipboardWithCopyEvent(html, text);
}

function writeClipboardWithCopyEvent(html: string | undefined, text: string): void {
  const handleCopy = (event: ClipboardEvent): void => {
    event.preventDefault();
    if (html !== undefined) event.clipboardData?.setData("text/html", html);
    event.clipboardData?.setData("text/plain", text);
  };
  document.addEventListener("copy", handleCopy);
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } finally {
    document.removeEventListener("copy", handleCopy);
  }
  if (!copied) throw new Error("浏览器拒绝写入剪贴板");
}

export async function writeImageBlobClipboard(sourceBlob: Blob): Promise<void> {
  const pngBlob = sourceBlob.type === "image/png" ? sourceBlob : await toPng(sourceBlob);
  await navigator.clipboard.write([
    new ClipboardItem({ "image/png": pngBlob })
  ]);
}

async function toPng(source: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("无法创建图片转换画布");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("图片转换为 PNG 失败"));
    }, "image/png");
  });
}
