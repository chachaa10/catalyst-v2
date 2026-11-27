import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, notFoundError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { hoursGate } from "../domain/lcc-workflow";
import { redactWarWeeks } from "../domain/placement-views";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  SectionCourseContext,
  StudentPlacementView,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "../domain/placement-views";
import { PlacementReadsRepository } from "./ports/placement-reads-repository";

const isAdviser = (actor: Actor): boolean => actor.role === "adviser";
const isStudent = (actor: Actor): boolean => actor.role === "student";

/**
 * The student placement.
 * The read returns the active placement, or the latest completed one.
 * A student reads the own record only, and the query holds the user id.
 */
export const readStudentPlacement = Effect.fn(
  "placements.readStudentPlacement"
)(function* readStudentPlacement(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });
  if (!isStudent(input.actor)) {
    return yield* forbiddenError(
      "The student placement read belongs to the student account."
    );
  }
  const repository = yield* PlacementReadsRepository;
  const placement = yield* repository.readStudentPlacement({
    userId: input.actor.userId,
  });
  if (!placement) {
    return yield* notFoundError("The student holds no placement.");
  }
  return placement satisfies StudentPlacementView;
});

/** The section course that the signed-in account works inside. */
export const readSectionContexts = Effect.fn("placements.readSectionContexts")(
  function* readSectionContexts(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* PlacementReadsRepository;
    if (isAdviser(input.actor)) {
      return (yield* repository.listAdviserSectionContexts({
        userId: input.actor.userId,
      })) satisfies SectionCourseContext[];
    }
    if (isStudent(input.actor)) {
      return (yield* repository.listStudentSectionContexts({
        userId: input.actor.userId,
      })) satisfies SectionCourseContext[];
    }
    return yield* forbiddenError(
      "The section context belongs to a role account."
    );
  }
);

/**
 * The signed weeks of one placement, with the report id.
 * The student reads the own draft text. The adviser reads the draft summary
 * and the signed revisions only.
 */
export const listWarWeeks = Effect.fn("placements.listWarWeeks")(
  function* listWarWeeks(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* PlacementReadsRepository;
    const adviserId = isAdviser(input.actor) ? input.actor.userId : null;
    if (isStudent(input.actor)) {
      const own = yield* ownPlacement(input.actor);
      if (own.id !== input.placementId) {
        return yield* notFoundError("Placement not found.");
      }
    }
    if (!(isAdviser(input.actor) || isStudent(input.actor))) {
      return yield* forbiddenError("The week list belongs to a role account.");
    }
    const weeks = yield* repository.listWarWeeks({
      adviserId,
      placementId: input.placementId,
    });
    if (weeks.length === 0 && adviserId) {
      const placements = yield* repository.listAdviserPlacements({
        adviserId,
      });
      if (!placements.some((row) => row.id === input.placementId)) {
        return yield* notFoundError("Placement not found.");
      }
    }
    return redactWarWeeks(weeks, input.actor.role) satisfies WarWeekView[];
  }
);

/** One week of the report, by report id. */
export const readWarWeek = Effect.fn("placements.readWarWeek")(
  function* readWarWeek(input: { actor: Actor; reportId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetId: input.reportId,
      targetType: "weekly_report",
    });
    if (!(isAdviser(input.actor) || isStudent(input.actor))) {
      return yield* forbiddenError("The week read belongs to a role account.");
    }
    const repository = yield* PlacementReadsRepository;
    const week = yield* repository.readWarWeek({
      adviserId: isAdviser(input.actor) ? input.actor.userId : null,
      reportId: input.reportId,
    });
    if (!week) {
      return yield* notFoundError("Weekly report not found.");
    }
    if (isStudent(input.actor)) {
      const own = yield* ownPlacement(input.actor);
      if (week.placementId !== own.id) {
        return yield* notFoundError("Weekly report not found.");
      }
    }
    return redactWarWeeks([week], input.actor.role)[0] as WarWeekView;
  }
);

/**
 * The signed revisions of one week, newest first.
 * The student reads the own report. The adviser reads the assigned placement.
 * The rows never hold draft text.
 */
export const listWarSubmissions = Effect.fn("placements.listWarSubmissions")(
  function* listWarSubmissions(input: { actor: Actor; reportId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetId: input.reportId,
      targetType: "weekly_report",
    });
    if (!(isAdviser(input.actor) || isStudent(input.actor))) {
      return yield* forbiddenError(
        "The revision history belongs to a role account."
      );
    }
    const repository = yield* PlacementReadsRepository;
    const rows = yield* repository.listWarSubmissions({
      adviserId: isAdviser(input.actor) ? input.actor.userId : null,
      reportId: input.reportId,
    });
    if (rows.length === 0) {
      return yield* notFoundError("Weekly report not found.");
    }
    if (isStudent(input.actor)) {
      const own = yield* ownPlacement(input.actor);
      const week = yield* repository.readWarWeek({
        adviserId: null,
        reportId: input.reportId,
      });
      if (!week || week.placementId !== own.id) {
        return yield* notFoundError("Weekly report not found.");
      }
    }
    return rows satisfies WarSubmissionHistoryRow[];
  }
);

/** Every Narrative Report revision of one placement. */
export const listNarrativeHistory = Effect.fn(
  "placements.listNarrativeHistory"
)(function* listNarrativeHistory(input: { actor: Actor; placementId: string }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "narrative_report",
    targetId: input.placementId,
    targetType: "placement",
  });
  if (!(isAdviser(input.actor) || isStudent(input.actor))) {
    return yield* forbiddenError(
      "The report history belongs to a role account."
    );
  }
  if (isStudent(input.actor)) {
    const own = yield* ownPlacement(input.actor);
    if (own.id !== input.placementId) {
      return yield* notFoundError("Placement not found.");
    }
  }
  const repository = yield* PlacementReadsRepository;
  return (yield* repository.listNarrativeHistory({
    adviserId: isAdviser(input.actor) ? input.actor.userId : null,
    placementId: input.placementId,
  })) satisfies NarrativeHistoryRow[];
});

/** The placements where the adviser is the adviser of record. */
export const listAdviserPlacements = Effect.fn(
  "placements.listAdviserPlacements"
)(function* listAdviserPlacements(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });
  if (!isAdviser(input.actor)) {
    return yield* forbiddenError(
      "The adviser list belongs to the adviser account."
    );
  }
  const repository = yield* PlacementReadsRepository;
  return (yield* repository.listAdviserPlacements({
    adviserId: input.actor.userId,
  })) satisfies AdviserPlacementRow[];
});

/** One placement with its signed weeks and its report history. */
export const readAdviserPlacement = Effect.fn(
  "placements.readAdviserPlacement"
)(function* readAdviserPlacement(input: { actor: Actor; placementId: string }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetId: input.placementId,
    targetType: "placement",
  });
  if (!isAdviser(input.actor)) {
    return yield* forbiddenError(
      "The adviser detail belongs to the adviser account."
    );
  }
  const repository = yield* PlacementReadsRepository;
  const rows = yield* repository.listAdviserPlacements({
    adviserId: input.actor.userId,
  });
  const placement = rows.find((row) => row.id === input.placementId);
  if (!placement) {
    return yield* notFoundError("Placement not found.");
  }
  const warWeeks = yield* repository.listWarWeeks({
    adviserId: input.actor.userId,
    placementId: input.placementId,
  });
  const narratives = yield* repository.listNarrativeHistory({
    adviserId: input.actor.userId,
    placementId: input.placementId,
  });
  return {
    narratives,
    narrativeGate: hoursGate(placement.hours),
    placement,
    warWeeks: redactWarWeeks(warWeeks, input.actor.role),
  };
});

/** The adviser queues: the signed weeks and the finished reports. */
export const readAdviserQueue = Effect.fn("placements.readAdviserQueue")(
  function* readAdviserQueue(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    if (!isAdviser(input.actor)) {
      return yield* forbiddenError("The queue belongs to the adviser account.");
    }
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "narrative_report",
      targetType: "narrative_report",
    });
    const repository = yield* PlacementReadsRepository;
    const queue = yield* repository.listAdviserQueue({
      adviserId: input.actor.userId,
    });
    return {
      counts: {
        narratives: queue.narratives.length,
        war: queue.war.length,
      },
      narratives: queue.narratives,
      war: redactWarWeeks(queue.war, input.actor.role),
    };
  }
);

/** The own placement id. A missing placement is a not-found answer. */
const ownPlacement = Effect.fn("placements.ownPlacement")(
  function* ownPlacement(actor: Actor) {
    const repository = yield* PlacementReadsRepository;
    const placement = yield* repository.readStudentPlacement({
      userId: actor.userId,
    });
    if (!placement) {
      return yield* notFoundError("The student holds no placement.");
    }
    return placement;
  }
);
