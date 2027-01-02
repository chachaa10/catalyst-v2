import {
  redactDraftText,
  redactWarWeeks,
} from "@core/modules/placements/domain/placement-views";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  SectionCourseContext,
  StudentPlacementView,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "@core/modules/placements/domain/placement-views";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import {
  placementForbiddenError,
  placementNotFoundError,
} from "./placement-errors";
import { PlacementReadsRepository } from "./ports/placement-reads-repository";

const loadOjtRecords = () =>
  Effect.promise(
    async () => await import("@core/modules/ojt-records/ojt-records.public")
  );

const forbiddenError = placementForbiddenError;
const notFoundError = placementNotFoundError;

const isAdviser = (actor: Actor) => actor.role === "adviser";
const isStudent = (actor: Actor) => actor.role === "student";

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
    return yield* forbiddenError("student_placement_read_student_only");
  }

  const repository = yield* PlacementReadsRepository;

  const placement = yield* repository.readStudentPlacement({
    userId: input.actor.userId,
  });

  if (!placement) {
    return yield* notFoundError("student_no_placement");
  }

  const { readWorkCreditSummary } = yield* loadOjtRecords();

  const credit = yield* readWorkCreditSummary({
    actor: input.actor,
    placementId: placement.id,
  });

  return {
    ...placement,
    hours: {
      ...placement.hours,
      recordedMinutes: credit.officialMinutes,
    },
    pefBlockedReason: credit.pefUnlocked
      ? null
      : "The evaluation form opens when official credited hours reach the locked PEF threshold.",
    pefOpen: credit.pefUnlocked,
  } satisfies StudentPlacementView;
});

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

    return yield* forbiddenError("section_context_role_account");
  }
);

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
        return yield* notFoundError("placement");
      }
    }

    if (!(isAdviser(input.actor) || isStudent(input.actor))) {
      return yield* forbiddenError("week_list_role_account");
    }

    const weeks = yield* repository.listWarWeeks({
      adviserId,
      placementId: input.placementId,
    });

    if (weeks.length === 0 && adviserId !== null && adviserId !== "") {
      const placements = yield* repository.listAdviserPlacements({
        adviserId,
      });

      if (!placements.some((row) => row.id === input.placementId)) {
        return yield* notFoundError("placement");
      }
    }

    return redactWarWeeks(weeks, input.actor.role) satisfies WarWeekView[];
  }
);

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
      return yield* forbiddenError("week_read_role_account");
    }

    const repository = yield* PlacementReadsRepository;

    const week = yield* repository.readWarWeek({
      adviserId: isAdviser(input.actor) ? input.actor.userId : null,
      reportId: input.reportId,
    });

    if (!week) {
      return yield* notFoundError("weekly_report");
    }

    if (isStudent(input.actor)) {
      const own = yield* ownPlacement(input.actor);

      if (week.placementId !== own.id) {
        return yield* notFoundError("weekly_report");
      }
    }

    return redactDraftText(week, input.actor.role);
  }
);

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
      return yield* forbiddenError("revision_history_role_account");
    }

    const repository = yield* PlacementReadsRepository;

    const rows = yield* repository.listWarSubmissions({
      adviserId: isAdviser(input.actor) ? input.actor.userId : null,
      reportId: input.reportId,
    });

    if (rows.length === 0) {
      return yield* notFoundError("weekly_report");
    }

    if (isStudent(input.actor)) {
      const own = yield* ownPlacement(input.actor);

      const week = yield* repository.readWarWeek({
        adviserId: null,
        reportId: input.reportId,
      });

      if (!week || week.placementId !== own.id) {
        return yield* notFoundError("weekly_report");
      }
    }

    return rows satisfies WarSubmissionHistoryRow[];
  }
);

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
    return yield* forbiddenError("report_history_role_account");
  }

  if (isStudent(input.actor)) {
    const own = yield* ownPlacement(input.actor);

    if (own.id !== input.placementId) {
      return yield* notFoundError("placement");
    }
  }

  const repository = yield* PlacementReadsRepository;

  return (yield* repository.listNarrativeHistory({
    adviserId: isAdviser(input.actor) ? input.actor.userId : null,
    placementId: input.placementId,
  })) satisfies NarrativeHistoryRow[];
});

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
    return yield* forbiddenError("adviser_list_adviser_only");
  }

  const repository = yield* PlacementReadsRepository;

  return (yield* repository.listAdviserPlacements({
    adviserId: input.actor.userId,
  })) satisfies AdviserPlacementRow[];
});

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
    return yield* forbiddenError("adviser_detail_adviser_only");
  }

  const repository = yield* PlacementReadsRepository;

  const rows = yield* repository.listAdviserPlacements({
    adviserId: input.actor.userId,
  });

  const placement = rows.find((row) => row.id === input.placementId);

  if (!placement) {
    return yield* notFoundError("placement");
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
    narrativeGate: (yield* loadOjtRecords()).hoursGate(placement.hours),
    placement,
    warWeeks: redactWarWeeks(warWeeks, input.actor.role),
  };
});

export const readAdviserQueue = Effect.fn("placements.readAdviserQueue")(
  function* readAdviserQueue(input: { actor: Actor; limit?: number }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });

    if (!isAdviser(input.actor)) {
      return yield* forbiddenError("queue_adviser_only");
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
      ...(input.limit === undefined ? {} : { limit: input.limit }),
    });

    return {
      counts: queue.counts,
      narratives: queue.narratives,
      war: redactWarWeeks(queue.war, input.actor.role),
    };
  }
);

const ownPlacement = Effect.fn("placements.ownPlacement")(
  function* ownPlacement(actor: Actor) {
    const repository = yield* PlacementReadsRepository;

    const placement = yield* repository.readStudentPlacement({
      userId: actor.userId,
    });

    if (!placement) {
      return yield* notFoundError("student_no_placement");
    }

    return placement;
  }
);
