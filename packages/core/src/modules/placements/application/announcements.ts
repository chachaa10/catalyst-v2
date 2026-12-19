import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { authorize } from "@core/modules/identity/identity.public";
import {
  announcementProblems,
  announcementReasonProblem,
} from "@core/modules/placements/domain/announcement";
import type { Actor } from "@core/shared/actor";
import {
  forbiddenError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { DateTime, Effect, Option } from "effect";

import { AnnouncementRepository } from "./ports/announcement-repository";

const toAnnouncementDate = (value: string) => {
  const parsed = DateTime.make(value);

  return Option.isNone(parsed)
    ? new Date(Number.NaN)
    : DateTime.toDate(parsed.value);
};

const requireAdviser = Effect.fn("placements.requireAdviser")(
  function* requireAdviser(actor: Actor) {
    if (actor.role !== "adviser") {
      const failure: AppError = forbiddenError(
        "The notice belongs to the adviser account."
      );

      return yield* failure;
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

    const [firstProblem] = announcementProblems({
      body: input.body,
      endsAt,
      title: input.title,
    });

    if (firstProblem !== undefined) {
      const failure: AppError = validationError(firstProblem);

      return yield* failure;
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

      const failure: AppError = forbiddenError(
        "The section course belongs to another adviser."
      );

      return yield* failure;
    }

    return yield* repository.postAnnouncement({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      body: input.body.trim(),
      endsAt,
      requiresAcknowledgment: input.requiresAcknowledgment ?? false,
      sectionCourseId: input.sectionCourseId,
      title: input.title.trim(),
    });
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
      const failure: AppError = notFoundError("Notice not found.");

      return yield* failure;
    }

    const title = (input.title ?? current.title).trim();
    const body = (input.body ?? current.body).trim();

    const currentEndsAt =
      current.endsAt === null || current.endsAt === ""
        ? null
        : toAnnouncementDate(current.endsAt);

    let endsAt = currentEndsAt;

    if (input.endsAt === null) {
      endsAt = null;
    } else if (input.endsAt !== undefined) {
      endsAt = toAnnouncementDate(input.endsAt);
    }

    const changed: string[] = [];

    if (input.title !== undefined && title !== current.title) {
      changed.push("title");
    }

    if (input.body !== undefined && body !== current.body) {
      changed.push("body");
    }

    if (
      input.endsAt !== undefined &&
      (endsAt?.toISOString() ?? null) !== current.endsAt
    ) {
      changed.push("endsAt");
    }

    if (
      input.requiresAcknowledgment !== undefined &&
      input.requiresAcknowledgment !== current.requiresAcknowledgment
    ) {
      changed.push("requiresAcknowledgment");
    }

    if (changed.length === 0) {
      const failure: AppError = validationError("Change at least one field.");

      return yield* failure;
    }

    const [firstProblem] = announcementProblems({ body, endsAt, title });

    if (firstProblem !== undefined) {
      const failure: AppError = validationError(firstProblem);

      return yield* failure;
    }

    return yield* repository.updateAnnouncement({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      announcementId: input.announcementId,
      body,
      changed,
      endsAt,
      previousTitle: current.title,
      ...(input.requiresAcknowledgment === undefined
        ? {}
        : { requiresAcknowledgment: input.requiresAcknowledgment }),
      title,
    });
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
    const failure: AppError = forbiddenError(
      "The section board belongs to the student account."
    );

    return yield* failure;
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
    const problem = announcementReasonProblem(input.reason);

    if (problem !== null) {
      const failure: AppError = validationError(problem);

      return yield* failure;
    }

    const repository = yield* AnnouncementRepository;

    return yield* repository.removeAnnouncement({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      announcementId: input.announcementId,
      reason: input.reason.trim(),
    });
  }
);
