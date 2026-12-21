import type { UploadProblemCode } from "@catalyst-v2/core/documents";

const uploadProblemCopy: Record<UploadProblemCode, string> = {
  file_empty: "The file is empty.",
  file_too_large: "The file is larger than 10 MB.",
  file_type_pdf: "Upload a PDF file.",
  file_type_scan: "Upload a PDF, JPG, or PNG file.",
};

export const uploadProblemMessageOf = (code: UploadProblemCode) =>
  uploadProblemCopy[code];
