import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { deliverBroadcast } from "@core/modules/notifications/notifications.public";
import type { Actor } from "@core/shared/actor";
import { Effect, Schema } from "effect";

import { authorizePlacement } from "./placement-authorize";
import {
  placementForbiddenError,
  placementDatabaseError,
  placementValidationError,
} from "./placement-errors";
import { AnnouncementRepository } from "./ports/announcement-repository";
import { inPlacementTransaction } from "./transaction";

export const broadcastSchema = Schema.Struct({
  title: Schema.Trim.check(Schema.isMinLength(3), Schema.isMaxLength(200)),
  body: Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(10_000)),
  audience: Schema.String.check(Schema.isMinLength(1)),
  important: Schema.Boolean,
  slug: Schema.optional(Schema.String.check(Schema.isMinLength(1))),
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
    const repo = yield* AnnouncementRepository;

    return yield* repo.setBroadcastEmail({ actorId: actor.userId, enabled });
  }
);

export const publishBroadcast = Effect.fn("placements.publishBroadcast")(
  function* publishBroadcast(
    input: { actor: Actor } & typeof broadcastSchema.Type
  ) {
    const scope = yield* publisher(
      input.actor,
      input.slug === undefined ? "create" : "update"
    );

    const data = yield* Schema.decodeEffect(broadcastSchema)(input).pipe(
      Effect.mapError(() => placementValidationError("announcement_no_changes"))
    );

    const repo = yield* AnnouncementRepository;

    return yield* inPlacementTransaction(
      "post_notice",
      Effect.gen(function* commitBroadcast() {
        const result = yield* repo.publishBroadcast({ ...scope, ...data });

        if (!result) {
          return yield* placementForbiddenError("section_course_other_adviser");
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
        yield* recordAuditEvent({
          actorId: scope.actorId,
          actorRole: scope.role,
          action:
            data.slug === undefined
              ? "announcement.post"
              : "announcement.update",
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
