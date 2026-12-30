import type { UploadedPdfAnalysis } from "./pdf-read.ts";

export interface UploadConfirmation {
  analysis: UploadedPdfAnalysis;
  bytes: Uint8Array;
  fileName: string;
  fileSize: number;
  matchedFormId: string;
}
