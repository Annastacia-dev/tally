// Saving Wrapped cards as images. The card on screen is drawn into a PNG at
// story size (1080 px wide), with its frame and shadow left off.

const WIDTH = 1080;

/** Wait until React has drawn the latest state and the browser has painted it. */
export function nextPaint() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

// The page's fonts, inlined once and reused for every card: fetching them again
// for each card is what makes saving slow.
let fonts: Promise<string> | null = null;

export async function cardToBlob(card: HTMLElement): Promise<Blob> {
  const { toBlob, getFontEmbedCSS } = await import("html-to-image");
  await document.fonts.ready;
  fonts ??= getFontEmbedCSS(card).catch((err) => {
    fonts = null;
    throw err;
  });
  const blob = await toBlob(card, {
    pixelRatio: WIDTH / card.offsetWidth,
    fontEmbedCSS: await fonts,
    style: { border: "none", borderRadius: "0", boxShadow: "none", margin: "0" },
  });
  if (!blob) throw new Error("Could not make the image.");
  return blob;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
