import { recordAuditEvent } from "@core/modules/audit/audit.public";
import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import {
  announcementProblemReasons,
  announcementReasonProblemReason,
} from "@core/modules/placements/domain/announcement";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import {
  placementForbiddenError,
  placementNotFoundError,
  placementValidationError,
} from "./placement-errors";
import type { AnnouncementRepositoryContract } from "./ports/announcement-repository";
import { AnnouncementRepository } from "./ports/announcement-repository";
import { inPlacementTransaction } from "./transaction";

const toAnnouncementDate = (value: string) => {
  const parsed = DateTime.make(value);

  return Option.isNone(parsed)
    ? new Date(Number.NaN)
    : DateTime.toDate(parsed.value);
};

const announcementEndsAtValue = (value: string | null) =>
  value === null || value === "" ? null : toAnnouncementDate(value);

const resolveAnnouncementEndsAt = (
  requested: string | null | undefined,
  current: string | null
) => {
  if (requested === null) {
    return null;
  }

  if (requested === undefined) {
    return announcementEndsAtValue(current);
  }

  return toAnnouncementDate(requested);
};

const announcementChangedFields = (input: {
  body: string;
  current: AnnouncementRow;
  endsAt: Date | null;
  next: {
    body?: string;
    endsAt?: string | null;
    requiresAcknowledgment?: boolean;
    title?: string;
  };
  title: string;
}) => {
  const changed: string[] = [];

  if (input.next.title !== undefined && input.title !== input.current.title) {
    changed.push("title");
  }

  if (input.next.body !== undefined && input.body !== input.current.body) {
    changed.push("body");
  }

  if (
    input.next.endsAt !== undefined &&
    (input.endsAt?.toISOString() ?? null) !== input.current.endsAt
  ) {
    changed.push("endsAt");
  }

  if (
    input.next.requiresAcknowledgment !== undefined &&
    input.next.requiresAcknowledgment !== input.current.requiresAcknowledgment
  ) {
    changed.push("requiresAcknowledgment");
  }

  return changed;
};

type AnnouncementUpdateInput = Parameters<
  AnnouncementRepositoryContract["updateAnnouncement"]
>[0];

const requireAdviser = Effect.fn("placements.requireAdviser")(
  function* requireAdviser(actor: Actor) {
    if (actor.role !== "adviser") {
      return yield* placementForbiddenError("notice_adviser_only");
    }

    return actor;
  }
);

export const postAnnouncement = Effect.fn("placements.postAnnouncement")(
  function* postAnnouncement(input: {
    actor: Actor;
    body: string;
    endsAt?: string | null;
    requiresAcknowledgment?: boolean;
    sectionCourseId: string;
    title: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "announcement",
      targetId: input.sectionCourseId,
      targetType: "announcement",
    });
    yield* requireAdviser(input.actor);

    const endsAt =
      input.endsAt === null || input.endsAt === undefined || input.endsAt === ""
        ? null
        : toAnnouncementDate(input.endsAt);

    const problems = announcementProblemReasons({
      body: input.body,
      endsAt,
      title: input.title,
    });

    const [firstProblem] = problems;

    if (firstProblem !== undefined) {
      return yield* placementValidationError(firstProblem.reason, {
        issues: problems,
      });
    }

    const repository = yield* AnnouncementRepository;

    const owned = yield* repository.adviserSectionCourseIds({
      adviserId: input.actor.userId,
    });

    if (!owned.includes(input.sectionCourseId)) {
      yield* recordAuditEvent({
        action: "announcement.create",
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        metadata: { sectionCourseId: input.sectionCourseId },
        outcome: "denied",
        reason: "out of scope",
        targetId: input.sectionCourseId,
        targetType: "announcement",
      });

      return yield* placementForbiddenError("section_course_other_adviser");
    }

    return yield* inPlacementTransaction(
      "post_notice",
      repository.postAnnouncement({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        body: input.body.trim(),
        endsAt,
        requiresAcknowledgment: input.requiresAcknowledgment ?? false,
        sectionCourseId: input.sectionCourseId,
        title: input.title.trim(),
      })
    );
  }
);

export const updateAnnouncement = Effect.fn("placements.updateAnnouncement")(
  function* updateAnnouncement(input: {
    actor: Actor;
    announcementId: string;
    body?: string;
    endsAt?: string | null;
    requiresAcknowledgment?: boolean;
    title?: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "announcement",
      targetId: input.announcementId,
      targetType: "announcement",
    });
    yield* requireAdviser(input.actor);
    const repository = yield* AnnouncementRepository;

    const current = yield* repository.readAdviserAnnouncement({
      adviserId: input.actor.userId,
      announcementId: input.announcementId,
    });

    if (!current) {
      return yield* placementNotFoundError("notice");
    }

    const title = (input.title ?? current.title).trim();
    const body = (input.body ?? current.body).trim();
    const endsAt = resolveAnnouncementEndsAt(input.endsAt, current.endsAt);

    const changed = announcementChangedFields({
      body,
      current,
      endsAt,
      next: input,
      title,
    });

    if (changed.length === 0) {
      return yield* placementValidationError("announcement_no_changes");
    }

    const problems = announcementProblemReasons({ body, endsAt, title });
    const [firstProblem] = problems;

    if (firstProblem !== undefined) {
      return yield* placementValidationError(firstProblem.reason, {
        issues: problems,
      });
    }

    const update: AnnouncementUpdateInput = {
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      announcementId: input.announcementId,
      body,
      changed,
      endsAt,
      previousTitle: current.title,
      title,
    };

    if (input.requiresAcknowledgment !== undefined) {
      update.requiresAcknowledgment = input.requiresAcknowledgment;
    }

    return yield* inPlacementTransaction(
      "save_notice",
      repository.updateAnnouncement(update)
    );
  }
);

export const listAdviserAnnouncements = Effect.fn(
  "placements.listAdviserAnnouncements"
)(function* listAdviserAnnouncements(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "announcement",
    targetType: "announcement",
  });
  yield* requireAdviser(input.actor);
  const repository = yield* AnnouncementRepository;

  return yield* repository.listAdviserAnnouncements({
    adviserId: input.actor.userId,
    now: yield* DateTime.nowAsDate,
  });
});

export const listSectionAnnouncements = Effect.fn(
  "placements.listSectionAnnouncements"
)(function* listSectionAnnouncements(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "announcement",
    targetType: "announcement",
  });

  if (input.actor.role !== "student") {
    return yield* placementForbiddenError("section_board_student_only");
  }

  const repository = yield* AnnouncementRepository;

  return yield* repository.listSectionAnnouncements({
    now: yield* DateTime.nowAsDate,
    userId: input.actor.userId,
  });
});

export const removeAnnouncement = Effect.fn("placements.removeAnnouncement")(
  function* removeAnnouncement(input: {
    actor: Actor;
    announcementId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "delete",
      actor: input.actor,
      resource: "announcement",
      targetId: input.announcementId,
      targetType: "announcement",
    });
    yield* requireAdviser(input.actor);
    const problem = announcementReasonProblemReason(input.reason);

    if (problem !== null) {
      return yield* placementValidationError(problem, { field: "reason" });
    }

    const repository = yield* AnnouncementRepository;

    return yield* inPlacementTransaction(
      "remove_notice",
      repository.removeAnnouncement({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        announcementId: input.announcementId,
        reason: input.reason.trim(),
      })
    );
  }
);
