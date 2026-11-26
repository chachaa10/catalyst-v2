/**
 * Read one private PDF from a multipart form.
 *
 * The first release checks the type and the size only. It does not scan for
 * malware. The screen never shows the upload inline.
 */
const maxBytes = 10 * 1024 * 1024;

export type PdfUpload =
  | { readonly message: string; readonly ok: false }
  | { readonly file: UploadedPdf; readonly ok: true };

export interface UploadedPdf {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
  sizeBytes: number;
}

export const readPdfUpload = async (
  request: Request,
  field: string
): Promise<PdfUpload> => readPdfFrom(await request.formData(), field);

/** Read the PDF from a form that the action already parsed. */
export const readPdfFrom = async (
  form: FormData,
  field: string
): Promise<PdfUpload> => {
  const value = form.get(field);

  if (!(value instanceof File)) {
    return { message: "Choose one PDF file.", ok: false };
  }

  if (value.size === 0) {
    return {
      message: "The file is empty. Choose the signed report.",
      ok: false,
    };
  }

  if (value.size > maxBytes) {
    return { message: "The file is larger than 10 MB.", ok: false };
  }

  const looksLikePdf =
    value.type === "application/pdf" ||
    value.name.toLowerCase().endsWith(".pdf");

  if (!looksLikePdf) {
    return { message: "Choose a PDF file.", ok: false };
  }

  return {
    file: {
      bytes: new Uint8Array(await value.arrayBuffer()),
      contentType: "application/pdf",
      fileName: value.name,
      sizeBytes: value.size,
    },
    ok: true,
  };
};
