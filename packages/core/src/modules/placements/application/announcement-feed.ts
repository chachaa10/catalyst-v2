import {
  buildAnnouncementFeed,
  toAnnouncementFeedItem,
} from "@core/modules/placements/domain/announcement-feed-view";
import type {
  AnnouncementFeedItem,
  AnnouncementFeedResult,
} from "@core/modules/placements/domain/announcement-feed-view";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import {
  placementConflictError,
  placementForbiddenError,
  placementNotFoundError,
  placementValidationError,
} from "./placement-errors";
import { AnnouncementFeedRepository } from "./ports/announcement-feed-repository";
import { inPlacementTransaction } from "./transaction";

const requireStudent = (actor: Actor) =>
  actor.role === "student"
    ? Effect.succeed(actor)
    : Effect.fail(placementForbiddenError("announcement_student_only"));

export const listStudentAnnouncements = Effect.fn(
  "placements.listStudentAnnouncements"
)(function* listStudentAnnouncements(input: {
  actor: Actor;
  audience?: "all" | "school" | "adviser";
  now?: Date;
  query?: string;
  view?: "active" | "archive";
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "announcement",
    targetType: "announcement",
  });
  yield* requireStudent(input.actor);

  const repository = yield* AnnouncementFeedRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const { assignedAdviserId, records } =
    yield* repository.listStudentAnnouncementFeed({
      now,
      userId: input.actor.userId,
    });

  return buildAnnouncementFeed(records, now, {
    assignedAdviserId,
    filter: input.audience ?? "all",
    query: input.query ?? "",
  }) satisfies AnnouncementFeedResult;
});

export const markStudentAnnouncementRead = Effect.fn(
  "placements.markStudentAnnouncementRead"
)(function* markStudentAnnouncementRead(input: {
  actor: Actor;
  now?: Date;
  slug: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "announcement",
    targetType: "announcement",
  });
  yield* requireStudent(input.actor);

  const repository = yield* AnnouncementFeedRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const found = yield* inPlacementTransaction(
    "read_announcement",
    repository.markStudentAnnouncementRead({
      now,
      slug: input.slug,
      userId: input.actor.userId,
    })
  );

  if (found === null) {
    return yield* placementNotFoundError("announcement");
  }

  return toAnnouncementFeedItem(
    found.record,
    now,
    found.assignedAdviserId
  ) satisfies AnnouncementFeedItem;
});

export const acknowledgeStudentAnnouncement = Effect.fn(
  "placements.acknowledgeStudentAnnouncement"
)(function* acknowledgeStudentAnnouncement(input: {
  actor: Actor;
  now?: Date;
  slug: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "announcement",
    targetType: "announcement",
  });
  yield* requireStudent(input.actor);

  const repository = yield* AnnouncementFeedRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const result = yield* inPlacementTransaction(
    "acknowledge_announcement",
    repository.acknowledgeStudentAnnouncement({
      now,
      slug: input.slug,
      userId: input.actor.userId,
    })
  );

  if (result.kind === "not_found") {
    return yield* placementNotFoundError("announcement");
  }

  if (result.kind === "not_required") {
    return yield* placementValidationError(
      "announcement_acknowledgment_not_required"
    );
  }

  if (result.kind === "not_active") {
    return yield* placementConflictError("announcement_not_active");
  }

  return toAnnouncementFeedItem(
    result.record,
    now,
    result.assignedAdviserId
  ) satisfies AnnouncementFeedItem;
});

export const readStudentAnnouncement = Effect.fn(
  "placements.readStudentAnnouncement"
)(function* readStudentAnnouncement(input: {
  actor: Actor;
  now?: Date;
  slug: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "announcement",
    targetType: "announcement",
  });
  yield* requireStudent(input.actor);

  const repository = yield* AnnouncementFeedRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const found = yield* repository.readStudentAnnouncementDetail({
    now,
    slug: input.slug,
    userId: input.actor.userId,
  });

  if (found === null) {
    return yield* placementNotFoundError("announcement");
  }

  return toAnnouncementFeedItem(
    found.record,
    now,
    found.assignedAdviserId
  ) satisfies AnnouncementFeedItem;
});

export const openStudentAnnouncementAttachment = Effect.fn(
  "placements.openStudentAnnouncementAttachment"
)(function* openStudentAnnouncementAttachment(input: {
  actor: Actor;
  announcementSlug: string;
  fileSlug: string;
  now?: Date;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "announcement",
    targetType: "announcement",
  });
  yield* authorize({
    action: "download",
    actor: input.actor,
    resource: "document",
    targetId: input.fileSlug,
    targetType: "announcement_file",
  });
  yield* requireStudent(input.actor);

  const repository = yield* AnnouncementFeedRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const access = yield* repository.openStudentAnnouncementAttachment({
    announcementSlug: input.announcementSlug,
    fileSlug: input.fileSlug,
    now,
    userId: input.actor.userId,
  });

  if (access.kind === "not_found") {
    return yield* placementNotFoundError("announcement_file");
  }

  if (access.kind === "infected") {
    return yield* placementConflictError("announcement_file_infected");
  }

  return {
    fileName: access.fileName,
    sizeBytes: access.sizeBytes,
    storageKey: access.storageKey,
  };
});
