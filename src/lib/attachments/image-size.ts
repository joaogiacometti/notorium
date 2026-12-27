"use client";

/**
 * The natural size of a stored image, or null when it cannot be shown. Read
 * from the upload, not the picked file, because uploads are resized.
 *
 * @example const size = await readImageSize("/api/attachments/blob/…");
 */
export function readImageSize(
  src: string,
): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () =>
      resolve(
        image.naturalWidth && image.naturalHeight
          ? { width: image.naturalWidth, height: image.naturalHeight }
          : null,
      );
    image.onerror = () => resolve(null);
    image.src = src;
  });
}
