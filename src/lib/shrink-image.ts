// src/lib/shrink-image.ts

/**
 * Shrinks a photo in the browser before it is uploaded.
 *
 * A phone photo is often 3 to 8 MB, and a Server Action accepts 4.5 MB in
 * total (next.config.mjs), so a post with several photos would be refused
 * before any of our code ran. Redrawn at most `maxSide` pixels on the long
 * edge as a JPEG, a photo comes out at a few hundred kilobytes and still looks
 * sharp in the feed. The server re-encodes it to WebP and strips metadata
 * either way (upload-store.ts); this only makes it small enough to send.
 *
 * It also lets a browser that can display a format the server cannot read
 * (Safari with an iPhone's HEIC) hand over a JPEG instead.
 *
 * Returns the original file when the browser cannot decode it, so the server
 * can give its own message about the format.
 */
export async function shrinkImage(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return file

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    return file
  }
  // White under any transparency: JPEG has no alpha, and black is what it would otherwise become.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) return file

  const name = file.name.replace(/\.[^.]+$/, '') || 'photo'
  return new File([blob], `${name}.jpg`, { type: 'image/jpeg' })
}
