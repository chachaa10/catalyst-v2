export interface UploadedFormFile {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
  sizeBytes: number;
}

interface FormFileFailure {
  readonly message: string;
  readonly ok: false;
}

interface FormFileSuccess {
  readonly file: UploadedFormFile;
  readonly ok: true;
}

export const readFormFile = async (formData: FormData, field: string) => {
  const value = formData.get(field);

  if (!(value instanceof File)) {
    return {
      message: "Choose a file to upload.",
      ok: false,
    } satisfies FormFileFailure;
  }

  if (value.size === 0) {
    return {
      message: "The file is empty. Choose a file to upload.",
      ok: false,
    } satisfies FormFileFailure;
  }

  const bytes = new Uint8Array(await value.arrayBuffer());

  return {
    file: {
      bytes,
      contentType: value.type || "application/octet-stream",
      fileName: value.name,
      sizeBytes: value.size,
    },
    ok: true,
  } satisfies FormFileSuccess;
};
