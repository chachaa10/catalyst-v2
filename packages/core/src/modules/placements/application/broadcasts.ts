import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { getActor } from "@core/modules/identity/identity.public";
import { deliverBroadcast } from "@core/modules/notifications/notifications.public";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { authorizePlacement } from "./placement-authorize";
import {
  placementForbiddenError,
  placementDatabaseError,
  placementValidationError,
} from "./placement-errors";
import type {
  BroadcastAttachmentInput,
  BroadcastFiltersInput,
  DueBroadcast,
} from "./ports/announcement-repository";
import { AnnouncementRepository } from "./ports/announcement-repository";
import { inPlacementTransaction } from "./transaction";

const broadcastFiltersSchema = Schema.Struct({
  programId: Schema.optional(Schema.String),
  sectionId: Schema.optional(Schema.String),
  termId: Schema.optional(Schema.String),
  yearLevel: Schema.optional(Schema.Finite),
});

export const broadcastSchema = Schema.Struct({
  title: Schema.Trim.check(Schema.isMinLength(3), Schema.isMaxLength(200)),
  body: Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(10_000)),
  audience: Schema.String.check(Schema.isMinLength(1)),
  important: Schema.Boolean,
  draft: Schema.optional(Schema.Boolean),
  filters: Schema.optional(broadcastFiltersSchema),
  publishAt: Schema.optional(Schema.Date),
  slug: Schema.optional(Schema.String.check(Schema.isMinLength(1))),
  scheduledSlug: Schema.optional(Schema.String.check(Schema.isMinLength(1))),
});

const publisher = Effect.fn("placements.publisher")(function* publisher(
  actor: Actor,
  action: "read" | "create" | "update"
) {
  if (actor.role !== "admin" && actor.role !== "adviser") {
    return yield* placementForbiddenError("section_course_other_adviser");
  }

  yield* authorizePlacement({
    actor,
    action,
    resource: "announcement",
    targetType: "announcement",
  });

  return { actorId: actor.userId, role: actor.role };
});

export const broadcastOptions = Effect.fn("placements.broadcastOptions")(
  function* broadcastOptions(actor: Actor) {
    const scope = yield* publisher(actor, "read");
    const repo = yield* AnnouncementRepository;

    return yield* repo.broadcastOptions(scope);
  }
);

export const setBroadcastEmail = Effect.fn("placements.setBroadcastEmail")(
  function* setBroadcastEmail(actor: Actor, enabled: boolean) {
    if (
      actor.role !== "student" &&
      actor.role !== "adviser" &&
      actor.role !== "auditor" &&
      actor.role !== "admin"
    ) {
      return yield* placementForbiddenError("section_course_other_adviser");
    }

    const repo = yield* AnnouncementRepository;

    return yield* repo.setBroadcastEmail({ actorId: actor.userId, enabled });
  }
);

const saveBroadcast = Effect.fn("placements.publishBroadcast")(
  function* publishBroadcast(
    input: {
      actor: Actor;
      attachments?: readonly BroadcastAttachmentInput[];
    } & typeof broadcastSchema.Type,
    scheduledSlug?: string
  ) {
    const scope = yield* publisher(
      input.actor,
      input.slug === undefined ? "create" : "update"
    );

    const data = yield* Schema.decodeEffect(broadcastSchema)(input).pipe(
      Effect.mapError(() => placementValidationError("announcement_no_changes"))
    );

    if (
      data.publishAt !== undefined &&
      data.draft !== true &&
      (data.scheduledSlug !== undefined ||
        data.publishAt <= (yield* DateTime.nowAsDate))
    ) {
      return yield* placementValidationError(
        "announcement_ends_at_not_after_now"
      );
    }

    const repo = yield* AnnouncementRepository;

    return yield* inPlacementTransaction(
      "post_notice",
      Effect.gen(function* commitBroadcast() {
        const result = yield* repo.publishBroadcast({
          ...scope,
          ...data,
          attachments: input.attachments,
          scheduledSlug,
        });

        if (!result) {
          return yield* placementForbiddenError("action_not_allowed");
        }

        yield* Effect.forEach(
          result.recipients,
          (r) =>
            deliverBroadcast({
              userId: String(r.id),
              email: r.email,
              sendEmail: data.important || r.announcementEmail,
              slug: result.slug,
              title: data.title,
              audience: result.label,
            }),
          { discard: true }
        ).pipe(
          Effect.mapError((cause) =>
            placementDatabaseError("post_notice", cause)
          )
        );

        const action =
          data.publishAt === undefined
            ? "announcement.post"
            : "announcement.schedule";

        yield* recordAuditEvent({
          actorId: scope.actorId,
          actorRole: scope.role,
          action: data.slug === undefined ? action : "announcement.update",
          targetType: "announcement",
          targetId: result.slug,
          outcome: "done",
          metadata: { important: data.important, audience: data.audience },
        }).pipe(
          Effect.mapError((cause) =>
            placementDatabaseError("post_notice", cause)
          )
        );

        return { slug: result.slug, title: data.title };
      })
    );
  }
);

export const staffBroadcasts = Effect.fn("placements.staffBroadcasts")(
  function* staffBroadcasts(actor: Actor) {
    if (actor.role !== "adviser" && actor.role !== "auditor") {
      return yield* placementForbiddenError("section_course_other_adviser");
    }

    const repo = yield* AnnouncementRepository;

    return yield* repo.staffBroadcasts({ actorId: actor.userId });
  }
);

export const publishBroadcast = (
  input: {
    actor: Actor;
    attachments?: readonly BroadcastAttachmentInput[];
    filters?: BroadcastFiltersInput | undefined;
  } & typeof broadcastSchema.Type
) => saveBroadcast(input);

export const archiveBroadcast = Effect.fn("placements.archiveBroadcast")(
  function* archiveBroadcast(input: {
    actor: Actor;
    reason: string;
    slug: string;
  }) {
    const scope = yield* publisher(input.actor, "update");
    const reason = input.reason.trim();

    if (reason.length < 5) {
      return yield* placementValidationError("reason_too_short", {
        field: "reason",
      });
    }

    if (reason.length > 500) {
      return yield* placementValidationError("reason_too_long", {
        field: "reason",
      });
    }

    const repo = yield* AnnouncementRepository;

    const archived = yield* repo.archiveBroadcast({
      actorId: scope.actorId,
      reason,
      slug: input.slug,
    });

    if (!archived) {
      return yield* placementValidationError("announcement_no_changes");
    }

    yield* recordAuditEvent({
      actorId: scope.actorId,
      actorRole: scope.role,
      action: "announcement.archive",
      targetType: "announcement",
      targetId: input.slug,
      outcome: "done",
      reason,
      metadata: {},
    }).pipe(
      Effect.mapError((cause) => placementDatabaseError("post_notice", cause))
    );

    return true;
  }
);

const dispatchOne = (row: DueBroadcast) =>
  inPlacementTransaction(
    "post_notice",
    Effect.gen(function* dispatchOneBroadcast() {
      const repo = yield* AnnouncementRepository;

      if (
        row.scheduledAudience === null ||
        !(yield* repo.claimBroadcast(row))
      ) {
        return false;
      }

      const actor = yield* getActor({ userId: String(row.authorId) }).pipe(
        Effect.mapError((cause) => placementDatabaseError("post_notice", cause))
      );

      if (actor === null) {
        return false;
      }

      const rawAudience = row.scheduledAudience ?? "school";

      const audience = rawAudience.startsWith("scheduled:")
        ? rawAudience.slice("scheduled:".length)
        : rawAudience;

      const filters: BroadcastFiltersInput = {};

      if (row.programId !== null) {
        filters.programId = String(row.programId);
      }

      if (row.sectionId !== null) {
        filters.sectionId = String(row.sectionId);
      }

      if (row.termId !== null) {
        filters.termId = String(row.termId);
      }

      if (row.yearLevel !== null) {
        filters.yearLevel = row.yearLevel;
      }

      return yield* saveBroadcast(
        {
          actor,
          filters,
          important: row.important,
          audience,
          body: row.body,
          title: row.title,
        },
        row.slug
      ).pipe(
        Effect.as(true),
        Effect.catchTag("PlacementForbiddenError", () => Effect.succeed(false))
      );
    })
  );

export const dispatchBroadcasts = Effect.fn("placements.dispatchBroadcasts")(
  function* dispatchBroadcasts(now?: Date) {
    const repo = yield* AnnouncementRepository;
    const rows = yield* repo.dueBroadcasts(now ?? (yield* DateTime.nowAsDate));

    const results = yield* Effect.forEach(rows, dispatchOne, {
      concurrency: 1,
    });

    return results.filter(Boolean).length;
  }
);
