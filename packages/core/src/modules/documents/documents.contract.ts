import { Effect, Schema } from "effect";

import {
  documentTypes,
  maxFileBytes,
  scanStatuses,
  signedLinkSeconds,
} from "./domain/file-policy.js";

export const documentTypeSchema = Schema.Literals(documentTypes);
export const scanStatusSchema = Schema.Literals(scanStatuses);

export const uploadRecordSchema = Schema.Struct({
  declaredType: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(120)
    )
  ),
  fileName: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(200)
    )
  ),
  ownerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  ownerType: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(40)
    )
  ),
  sizeBytes: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThan(0),
      Schema.isLessThanOrEqualTo(maxFileBytes)
    )
  ),
  storageKey: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(400)
    )
  ),
  type: documentTypeSchema,
});

export const privateFileSchema = Schema.Struct({
  documentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const signedLinkSecondsSchema = Schema.Int.pipe(
  Schema.check(Schema.isGreaterThan(0)),
  Schema.optional,
  Schema.withDecodingDefault(Effect.succeed(signedLinkSeconds))
);

export type UploadRecordPayload = Schema.Schema.Type<
  typeof uploadRecordSchema
>;

export type PrivateFilePayload = Schema.Schema.Type<typeof privateFileSchema>;
