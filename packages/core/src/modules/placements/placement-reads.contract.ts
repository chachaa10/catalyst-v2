import { Schema } from "effect";

import { ojtTemplateKinds } from "./domain/ojt-template.js";

export const ojtTemplateKindSchema = Schema.Literals(ojtTemplateKinds);

export const placementIdQuerySchema = Schema.Struct({
  placementId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const reportIdQuerySchema = Schema.Struct({
  reportId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const openTemplateSchema = Schema.Struct({
  kind: ojtTemplateKindSchema,
});

export const publishTemplateSchema = Schema.Struct({
  documentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  instructions: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(10),
      Schema.isMaxLength(2000)
    )
  ),
  kind: ojtTemplateKindSchema,
  sectionCourseId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type OpenTemplatePayload = Schema.Schema.Type<typeof openTemplateSchema>;

export type PublishTemplatePayload = Schema.Schema.Type<
  typeof publishTemplateSchema
>;

export const postAnnouncementSchema = Schema.Struct({
  body: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(10),
      Schema.isMaxLength(2000)
    )
  ),
  endsAt: Schema.optional(Schema.String.pipe(Schema.check(Schema.isTrimmed()))),
  requiresAcknowledgment: Schema.optional(Schema.Boolean),
  sectionCourseId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  title: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(3),
      Schema.isMaxLength(120)
    )
  ),
});

export const updateAnnouncementSchema = Schema.Struct({
  announcementId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  body: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMinLength(10),
        Schema.isMaxLength(2000)
      )
    )
  ),
  endsAt: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.check(Schema.isTrimmed())))
  ),
  requiresAcknowledgment: Schema.optional(Schema.Boolean),
  title: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMinLength(3),
        Schema.isMaxLength(120)
      )
    )
  ),
});

export const removeAnnouncementSchema = Schema.Struct({
  announcementId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(5),
      Schema.isMaxLength(500)
    )
  ),
});

export type PostAnnouncementPayload = Schema.Schema.Type<
  typeof postAnnouncementSchema
>;

export type RemoveAnnouncementPayload = Schema.Schema.Type<
  typeof removeAnnouncementSchema
>;

export type UpdateAnnouncementPayload = Schema.Schema.Type<
  typeof updateAnnouncementSchema
>;

export const reassignPlacementAdviserSchema = Schema.Struct({
  adviserId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  placementId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(5),
      Schema.isMaxLength(500)
    )
  ),
});

export const warSubmissionsQuerySchema = Schema.Struct({
  reportId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type ReassignPlacementAdviserPayload = Schema.Schema.Type<
  typeof reassignPlacementAdviserSchema
>;
