const PHOTO_SIZE = 600;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

export const photoDataUrlFromFile = async (file: File) => {
  if (file.type !== "image/jpeg" && file.type !== "image/png") {
    throw new Error("Choose a JPG or PNG image.");
  }

  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error("Choose an image smaller than 12 MB.");
  }

  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("The image could not be read.");
  }

  try {
    const side = Math.min(bitmap.width, bitmap.height);

    if (side === 0) {
      throw new Error("The image could not be read.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;

    const context = canvas.getContext("2d");

    if (context === null) {
      throw new Error("The image could not be processed.");
    }

    const offsetX = (bitmap.width - side) / 2;
    const offsetY = (bitmap.height - side) / 2;

    context.drawImage(
      bitmap,
      offsetX,
      offsetY,
      side,
      side,
      0,
      0,
      PHOTO_SIZE,
      PHOTO_SIZE
    );

    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    bitmap.close();
  }
};
