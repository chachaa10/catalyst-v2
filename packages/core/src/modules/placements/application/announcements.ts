import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  forbiddenError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { recordAuditEvent } from "../../audit/audit.public";
import { authorize } from "../../identity/identity.public";
import {
  announcementProblems,
  announcementReasonProblem,
} from "../domain/announcement";
import { AnnouncementRepository } from "./ports/announcement-repository";

const requireAdviser = Effect.fn("placements.requireAdviser")(
  function* requireAdviser(actor: Actor) {
    if (actor.role !== "adviser") {
      return yield* forbiddenError(
        "The notice belongs to the adviser account."
      );
    }
  }
);

/**
 * The adviser posts one notice to one own section course.
 * A section course outside the assignment answers forbidden and writes a
 * denial row, so the refusal is never a silent empty result.
 */
export const postAnnouncement = Effect.fn("placements.postAnnouncement")(
  function* postAnnouncement(input: {
    actor: Actor;
    body: string;
    endsAt?: string | null;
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
    const endsAt = input.endsAt ? new Date(input.endsAt) : null;
    const [firstProblem] = announcementProblems({
      body: input.body,
      endsAt,
      title: input.title,
    });
    if (firstProblem) {
      return yield* validationError(firstProblem);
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
      return yield* forbiddenError(
        "The section course belongs to another adviser."
      );
    }
    return yield* repository.postAnnouncement({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      body: input.body.trim(),
      endsAt,
      sectionCourseId: input.sectionCourseId,
      title: input.title.trim(),
    });
  }
);

/**
 * The adviser edits one own notice.
 * The row keeps its id, and the audit row holds the changed fields and the
 * previous title. The edit sends no notice.
 */
export const updateAnnouncement = Effect.fn("placements.updateAnnouncement")(
  function* updateAnnouncement(input: {
    actor: Actor;
    announcementId: string;
    body?: string;
    endsAt?: string | null;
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
      return yield* notFoundError("Notice not found.");
    }
    const title = (input.title ?? current.title).trim();
    const body = (input.body ?? current.body).trim();
    const currentEndsAt = current.endsAt ? new Date(current.endsAt) : null;
    let endsAt = currentEndsAt;
    if (input.endsAt === null) {
      endsAt = null;
    } else if (input.endsAt !== undefined) {
      endsAt = new Date(input.endsAt);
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
    if (changed.length === 0) {
      return yield* validationError("Change at least one field.");
    }
    const [firstProblem] = announcementProblems({ body, endsAt, title });
    if (firstProblem) {
      return yield* validationError(firstProblem);
    }
    return yield* repository.updateAnnouncement({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      announcementId: input.announcementId,
      body,
      changed,
      endsAt,
      previousTitle: current.title,
      title,
    });
  }
);

/** The notices of the own section courses. A removed notice stays out. */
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
    now: new Date(),
  });
});

/** The posted notices of the student section courses. */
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
    return yield* forbiddenError(
      "The section board belongs to the student account."
    );
  }
  const repository = yield* AnnouncementRepository;
  return yield* repository.listSectionAnnouncements({
    now: new Date(),
    userId: input.actor.userId,
  });
});

/**
 * The adviser removes one own notice.
 * The row stays with its removal time, and the audit row holds the reason.
 */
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
    if (problem) {
      return yield* validationError(problem);
    }
    const repository = yield* AnnouncementRepository;
    const removed = yield* repository.removeAnnouncement({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      announcementId: input.announcementId,
      reason: input.reason.trim(),
    });
    if (!removed) {
      return yield* notFoundError("Notice not found.");
    }
    return removed;
  }
);
