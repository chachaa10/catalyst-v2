import { z } from "zod";

import {
  documentTypes,
  maxFileBytes,
  scanStatuses,
  signedLinkSeconds,
} from "./domain/file-policy";

export const documentTypeSchema = z.enum(documentTypes);
export const scanStatusSchema = z.enum(scanStatuses);

export const uploadRecordSchema = z.object({
  declaredType: z.string().trim().min(1).max(120),
  fileName: z.string().trim().min(1).max(200),
  ownerId: z.string().trim().min(1),
  ownerType: z.string().trim().min(1).max(40),
  sizeBytes: z.coerce.number().int().positive().max(maxFileBytes),
  storageKey: z.string().trim().min(1).max(400),
  type: documentTypeSchema,
});

export const privateFileSchema = z.object({
  documentId: z.string().trim().min(1),
});

export const signedLinkSecondsSchema = z
  .number()
  .int()
  .positive()
  .default(signedLinkSeconds);

export type UploadRecordPayload = z.infer<typeof uploadRecordSchema>;

export type PrivateFilePayload = z.infer<typeof privateFileSchema>;
