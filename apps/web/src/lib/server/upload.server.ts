import { Buffer } from "node:buffer";

export interface FileUpload {
  readonly base64: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface ImageUpload extends FileUpload {
  readonly mimeType: "image/jpeg" | "image/png";
}

interface UploadMessages {
  readonly missing?: string | undefined;
  readonly tooLarge?: string | undefined;
  readonly type?: string | undefined;
}

interface UploadOptions {
  readonly allowedTypes?: readonly string[] | null | undefined;
  readonly maxBytes?: number | undefined;
  readonly messages?: UploadMessages | undefined;
  readonly required?: boolean | undefined;
}

export interface ImageUploadOptions {
  readonly acceptedTypes?: readonly ("image/jpeg" | "image/png")[] | undefined;
  readonly maxBytes?: number | undefined;
  readonly messages?: UploadMessages | undefined;
  readonly required?: boolean | undefined;
}

interface UploadRead<T> {
  readonly file?: T | undefined;
  readonly problem?: string | undefined;
}

const imageMimeTypes = ["image/jpeg", "image/png"] as const;

const isImageMimeType = (value: string): value is ImageUpload["mimeType"] =>
  value === "image/jpeg" || value === "image/png";

export const readFileUpload = async (
  value: FormDataEntryValue | null,
  options?: UploadOptions
) => {
  const maxBytes = options?.maxBytes ?? 1_200_000;
  const messages = options?.messages;

  if (!(value instanceof File) || value.size === 0) {
    return (
      options?.required === true
        ? { problem: messages?.missing ?? "Choose a file." }
        : {}
    ) satisfies UploadRead<FileUpload>;
  }

  const allowed = options?.allowedTypes ?? null;

  if (allowed !== null && !allowed.includes(value.type)) {
    return {
      problem: messages?.type ?? "Choose a supported file.",
    } satisfies UploadRead<FileUpload>;
  }

  if (value.size > maxBytes) {
    return {
      problem: messages?.tooLarge ?? "Choose a smaller file.",
    } satisfies UploadRead<FileUpload>;
  }

  const bytes = new Uint8Array(await value.arrayBuffer());

  return {
    file: {
      base64: Buffer.from(bytes).toString("base64"),
      fileName: value.name,
      mimeType: value.type,
      sizeBytes: value.size,
    },
  } satisfies UploadRead<FileUpload>;
};

export const readImageUpload = async (
  value: FormDataEntryValue | null,
  options?: ImageUploadOptions
) => {
  const read = await readFileUpload(value, {
    allowedTypes: options?.acceptedTypes ?? imageMimeTypes,
    maxBytes: options?.maxBytes,
    messages: {
      missing: options?.messages?.missing ?? "Choose a JPEG or PNG image.",
      tooLarge: options?.messages?.tooLarge ?? "Choose a smaller image.",
      type: options?.messages?.type ?? "Choose a JPEG or PNG image.",
    },
    required: options?.required,
  });

  if (read.file === undefined) {
    return (
      read.problem === undefined ? {} : { problem: read.problem }
    ) satisfies UploadRead<ImageUpload>;
  }

  const { mimeType } = read.file;

  if (!isImageMimeType(mimeType)) {
    return {
      problem: options?.messages?.type ?? "Choose a JPEG or PNG image.",
    } satisfies UploadRead<ImageUpload>;
  }

  return {
    file: {
      ...read.file,
      mimeType,
    },
  } satisfies UploadRead<ImageUpload>;
};
