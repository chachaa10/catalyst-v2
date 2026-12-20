import {
  inboxAttachmentLimit,
  inboxAttachmentMimeTypes,
  inboxBodyMaxLength,
  inboxCategories,
  inboxViews,
} from "./domain/inbox-types";
import { Effect, Schema } from "effect";

const nonEmptyMessage = Schema.makeFilter(
  (value: string) => value.trim().length > 0,
  { message: "Enter a message." }
);

const allowedMimeType = Schema.makeFilter(
  (value: string) =>
    inboxAttachmentMimeTypes.some(
      (type) => type === value.trim().toLowerCase()
    ),
  { message: "Upload a PDF, JPG, or PNG file." }
);

export const inboxSendSchema = Schema.Struct({
  body: Schema.String.pipe(
    Schema.check(
      Schema.isMaxLength(inboxBodyMaxLength, {
        message: `Keep the message to ${inboxBodyMaxLength} characters or fewer.`,
      }),
      nonEmptyMessage
    )
  ),
  nonce: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(100)))
  ),
  threadSlug: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export const inboxAttachmentMetaSchema = Schema.Struct({
  checksumSha256: Schema.String.pipe(
    Schema.check(Schema.isPattern(/^[0-9a-f]{64}$/iu))
  ),
  fileName: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  mimeType: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), allowedMimeType)
  ),
  sizeBytes: Schema.Number.pipe(
    Schema.check(Schema.isInt(), Schema.isGreaterThan(0))
  ),
  storageKey: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export const inboxAttachmentsSchema = Schema.Array(inboxAttachmentMetaSchema).pipe(
  Schema.check(Schema.isMaxLength(inboxAttachmentLimit))
);

export const inboxAboutSchema = Schema.Struct({
  subjectSlug: Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))),
  subjectType: Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))),
});

export const inboxStartSchema = Schema.Struct({
  subjectSlug: Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))),
  subjectType: Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))),
});

export const announcementInquirySchema = Schema.Struct({
  announcementSlug: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  body: Schema.String.pipe(
    Schema.check(
      Schema.isMaxLength(inboxBodyMaxLength, {
        message: `Keep the message to ${inboxBodyMaxLength} characters or fewer.`,
      }),
      nonEmptyMessage
    )
  ),
  nonce: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(100)))
  ),
});

export const noticeActionSchema = Schema.Struct({
  noticeId: Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))),
});

export const noticeRetrySchema = Schema.Struct({
  id: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message: "No notice was selected." })
    )
  ),
});

export const inboxViewSchema = Schema.Literals(inboxViews);

export const inboxCategorySchema = Schema.Literals(inboxCategories);

export const inboxSearchSchema = Schema.String.pipe(
  Schema.check(Schema.isMaxLength(120))
);

export const noticeQuerySchema = Schema.Struct({
  category: Schema.optional(Schema.String),
  from: Schema.optional(Schema.String),
  q: Schema.optional(Schema.String),
  to: Schema.optional(Schema.String),
  view: Schema.optional(Schema.String),
});

export type InboxSendPayload = Schema.Schema.Type<typeof inboxSendSchema>;

export type AnnouncementInquiryPayload = Schema.Schema.Type<
  typeof announcementInquirySchema
>;

export type NoticeActionPayload = Schema.Schema.Type<typeof noticeActionSchema>;

export type NoticeRetryPayload = Schema.Schema.Type<typeof noticeRetrySchema>;

export const decodeInboxSend = (raw: unknown) =>
  Effect.gen(function* decodeInboxSendEffect() {
    return yield* Schema.decodeUnknownEffect(inboxSendSchema, {
      errors: "all",
    })(raw);
  });
