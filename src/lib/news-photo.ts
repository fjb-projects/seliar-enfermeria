import { NEWS_PHOTO_MAX_BYTES } from "./news";

const MAX_SIDE = 1600;

export function fitPhoto(width: number, height: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Redraws the chosen file in the browser before it is uploaded. Besides making it small, the new
 * image carries none of the camera metadata, such as where a photo was taken.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const unreadable = "No se pudo leer la foto. Usa un archivo JPG, PNG o WebP.";
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error(unreadable);
  });
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fitPhoto(bitmap.width, bitmap.height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error(unreadable);
  // Transparent areas would turn black in the JPEG fallback.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));
  // Some browsers cannot write WebP and hand back a PNG instead.
  const webp = await encode("image/webp");
  const photo = webp?.type === "image/webp" ? webp : await encode("image/jpeg");
  if (!photo) throw new Error(unreadable);
  if (photo.size > NEWS_PHOTO_MAX_BYTES) throw new Error("La foto es demasiado pesada.");
  return photo;
}
