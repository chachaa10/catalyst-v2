import { Buffer } from "node:buffer";

export interface ImageUpload {
  readonly base64: string;
  readonly fileName: string;
  readonly mimeType: "image/jpeg" | "image/png";
  readonly sizeBytes: number;
}

export const readImageUpload = async (
  value: FormDataEntryValue | null,
  options?: {
    readonly maxBytes?: number;
    readonly required?: boolean;
  }
) => {
  const maxBytes = options?.maxBytes ?? 1_200_000;

  if (!(value instanceof File) || value.size === 0) {
    return options?.required === true
      ? { problem: "Choose a JPEG or PNG image." }
      : {};
  }

  if (value.type !== "image/jpeg" && value.type !== "image/png") {
    return { problem: "Choose a JPEG or PNG image." };
  }

  if (value.size > maxBytes) {
    return { problem: "Choose a smaller image." };
  }

  const bytes = new Uint8Array(await value.arrayBuffer());

  return {
    file: {
      base64: Buffer.from(bytes).toString("base64"),
      fileName: value.name,
      mimeType: value.type,
      sizeBytes: value.size,
    } satisfies ImageUpload,
  };
};
