export type PlacementStageKey =
  | "pending_requirements"
  | "awaiting_clearance"
  | "cleared_to_start"
  | "active"
  | "on_hold"
  | "pending_completion_review"
  | "completed"
  | "cancelled"
  | "terminated";

export const placementStageLabels: Record<PlacementStageKey, string> = {
  active: "Active",
  awaiting_clearance: "Awaiting clearance",
  cancelled: "Cancelled",
  cleared_to_start: "Cleared to start",
  completed: "Completed",
  on_hold: "On hold",
  pending_completion_review: "Pending completion review",
  pending_requirements: "Pending requirements",
  terminated: "Terminated",
};

export type ClearanceState =
  | "none"
  | "not_submitted"
  | "awaiting_review"
  | "returned"
  | "cleared";

export interface RecordsPlacementClearance {
  granted: boolean;
  reviewFeedback: string | null;
  reviewedAt: string | null;
  revision: number | null;
  state: ClearanceState;
  status: string | null;
  submittedAt: string | null;
}

export interface RecordsPlacementAttendance {
  actor: string;
  label: string;
  reason: string;
  unlocked: boolean;
}

export interface RecordsPlacementHours {
  approvedMinutes: number;
  carryOverMinutes: number;
  excessMinutes: number;
  officialMinutes: number;
  pefThresholdMinutes: number | null;
  pefUnlocked: boolean;
  pendingMinutes: number;
  progressPercent: number | null;
  remainingMinutes: number | null;
  targetMinutes: number | null;
}

export interface RecordsPlacementBlocker {
  actor: string;
  detail: string;
  key: string;
  title: string;
}

export interface RecordsPlacementAction {
  href: string;
  label: string;
}

export interface StudentRecordsPlacementView {
  adviserName: string;
  attendance: RecordsPlacementAttendance;
  blockers: RecordsPlacementBlocker[];
  carryOverMinutes: number;
  clearance: RecordsPlacementClearance;
  companyName: string;
  completedAt: string | null;
  confirmedAt: string;
  deployedAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  hours: RecordsPlacementHours;
  id: string;
  nextAction: RecordsPlacementAction | null;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  programCode: string;
  programName: string;
  schedule: string | null;
  sectionName: string | null;
  source: "portal" | "external";
  stageKey: PlacementStageKey;
  stageLabel: string;
  status: string;
  supervisorContact: string | null;
  supervisorName: string | null;
  today: string;
  workArrangement: string | null;
  workLocation: string | null;
}

export interface RecordsPlacementClearanceFact {
  reviewFeedback: string | null;
  reviewedAt: string | null;
  revision: number | null;
  status: string;
  submittedAt: string | null;
}

export interface StudentRecordsPlacementFacts {
  adviserName: string;
  approvedMinutes: number;
  carryOverMinutes: number;
  clearanceSubmission: RecordsPlacementClearanceFact | null;
  companyName: string;
  completedAt: string | null;
  confirmedAt: string;
  deployedAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  pendingMinutes: number;
  positionTitle: string;
  programCode: string;
  programName: string;
  requiredHoursSnapshot: number;
  schedule: string | null;
  sectionName: string | null;
  slug: string;
  source: "portal" | "external";
  status: string;
  supervisorContact: string | null;
  supervisorName: string | null;
  workArrangement: string | null;
  workLocation: string | null;
}

export type ScheduleItemKind =
  | "placement_start"
  | "placement_end"
  | "requirement_deadline"
  | "weekly_report";

export interface ScheduleItem {
  allDay: boolean;
  at: string;
  detail: string;
  href: string;
  id: string;
  kind: ScheduleItemKind;
  title: string;
}

export interface StudentScheduleView {
  items: ScheduleItem[];
  placement: {
    companyName: string;
    officialCompletionDate: string | null;
    officialStartDate: string | null;
    slug: string;
  } | null;
}

export interface RequirementDeadlineFact {
  deadline: string;
  name: string;
  slug: string;
  stage: string;
}

export interface WeeklyReportFact {
  slug: string;
  status: string;
  weekEndDate: string;
  weekStartDate: string;
}

export interface StudentScheduleFacts {
  placement: {
    companyName: string;
    officialCompletionDate: string | null;
    officialStartDate: string | null;
    slug: string;
  } | null;
  requirementDeadlines: RequirementDeadlineFact[];
  weeklyReports: WeeklyReportFact[];
}

const manilaDayFormat = new Intl.DateTimeFormat("en-CA", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Asia/Manila",
  year: "numeric",
});

export const manilaDateKey = (date: Date) => {
  const parts = manilaDayFormat.formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));

  return `${values.get("year") ?? "1970"}-${values.get("month") ?? "01"}-${values.get("day") ?? "01"}`;
};

const dayFormat = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

export const formatDateKey = (key: string) =>
  dayFormat.format(new Date(`${key}T00:00:00.000Z`));

const stageOf = (input: {
  clearanceGranted: boolean;
  officialStartDate: string | null;
  status: string;
  today: string;
}) => {
  if (input.status === "pending_requirements") {
    return "pending_requirements" satisfies PlacementStageKey;
  }

  if (input.status === "pending_deployment") {
    return "awaiting_clearance" satisfies PlacementStageKey;
  }

  if (input.status === "inactive") {
    return "on_hold" satisfies PlacementStageKey;
  }

  if (input.status === "pending_completion_review") {
    return "pending_completion_review" satisfies PlacementStageKey;
  }

  if (input.status === "completed") {
    return "completed" satisfies PlacementStageKey;
  }

  if (input.status === "cancelled") {
    return "cancelled" satisfies PlacementStageKey;
  }

  if (input.status === "terminated") {
    return "terminated" satisfies PlacementStageKey;
  }

  if (input.status === "active") {
    if (!input.clearanceGranted) {
      return "awaiting_clearance" satisfies PlacementStageKey;
    }

    if (
      input.officialStartDate !== null &&
      input.today < input.officialStartDate
    ) {
      return "cleared_to_start" satisfies PlacementStageKey;
    }

    return "active" satisfies PlacementStageKey;
  }

  return "pending_requirements" satisfies PlacementStageKey;
};

const clearanceStateOf = (input: {
  clearanceGranted: boolean;
  fact: RecordsPlacementClearanceFact | null;
  status: string;
}) => {
  if (input.fact !== null) {
    if (input.fact.status === "approved") {
      return "cleared" satisfies ClearanceState;
    }

    if (
      input.fact.status === "needs_revision" ||
      input.fact.status === "rejected"
    ) {
      return "returned" satisfies ClearanceState;
    }

    if (
      input.fact.status === "submitted" ||
      input.fact.status === "under_review"
    ) {
      return "awaiting_review" satisfies ClearanceState;
    }

    if (input.fact.status === "pending_submission") {
      return "not_submitted" satisfies ClearanceState;
    }

    return "none" satisfies ClearanceState;
  }

  if (input.clearanceGranted) {
    return "cleared" satisfies ClearanceState;
  }

  if (input.status === "cancelled" || input.status === "terminated") {
    return "none" satisfies ClearanceState;
  }

  return "not_submitted" satisfies ClearanceState;
};

const pendingAttendanceOf = (input: {
  clearance: RecordsPlacementClearance;
  officialStartDate: string | null;
  status: string;
}) => {
  if (input.clearance.state === "returned") {
    return {
      actor: "You",
      label: "Clearance returned",
      reason:
        "Correct the returned clearance submission in Requirements, then resubmit it.",
      unlocked: false,
    };
  }

  if (input.status === "pending_requirements") {
    return {
      actor: "You",
      label: "Requirements pending",
      reason:
        "Complete your initial requirements in Requirements before deployment clearance.",
      unlocked: false,
    };
  }

  if (input.status === "pending_deployment") {
    return {
      actor: "OJT adviser",
      label: "Awaiting clearance",
      reason:
        "Your OJT adviser reviews your deployment clearance. Attendance opens after clearance and on the official start date.",
      unlocked: false,
    };
  }

  return {
    actor: "OJT adviser",
    label: "Awaiting clearance",
    reason:
      "Official start and end dates must be confirmed before attendance opens.",
    unlocked: false,
  };
};

const attendanceOf = (input: {
  clearance: RecordsPlacementClearance;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  status: string;
  today: string;
}) => {
  if (input.status === "cancelled" || input.status === "terminated") {
    return {
      actor: "No further action",
      label: "Placement ended",
      reason: "This placement ended. Attendance is closed.",
      unlocked: false,
    };
  }

  if (input.status === "completed") {
    return {
      actor: "No further action",
      label: "Completed",
      reason: "This placement is complete and read-only.",
      unlocked: false,
    };
  }

  if (input.status === "inactive") {
    return {
      actor: "Authorized reviewer or OJT adviser",
      label: "On hold",
      reason: "Attendance is paused while the placement is on hold.",
      unlocked: false,
    };
  }

  if (!input.clearance.granted) {
    return pendingAttendanceOf(input);
  }

  if (
    input.officialStartDate !== null &&
    input.today < input.officialStartDate
  ) {
    return {
      actor: "Wait for the official start",
      label: "Cleared to start",
      reason: "Attendance opens on the official start date in Philippine time.",
      unlocked: false,
    };
  }

  if (
    input.status === "active" ||
    input.status === "pending_completion_review"
  ) {
    if (
      input.officialCompletionDate !== null &&
      input.today > input.officialCompletionDate
    ) {
      return {
        actor: "OJT adviser",
        label: "Authorized period ended",
        reason:
          "The authorized placement period ended. Ask your OJT adviser about an extension or transfer.",
        unlocked: false,
      };
    }

    return {
      actor: "You",
      label: "Attendance open",
      reason: "You can record attendance for authorized dates in Time records.",
      unlocked: true,
    };
  }

  return {
    actor: "OJT adviser",
    label: "Attendance locked",
    reason: "Attendance is not open for this placement.",
    unlocked: false,
  };
};

const nonEmptyText = (value: string | null | undefined, fallback: string) => {
  const text = value?.trim();

  return text !== undefined && text.length > 0 ? text : fallback;
};

const blockersOf = (input: {
  clearance: RecordsPlacementClearance;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  status: string;
  today: string;
}) => {
  const blockers: RecordsPlacementBlocker[] = [];

  if (input.clearance.state === "returned") {
    blockers.push({
      actor: "You",
      detail: nonEmptyText(
        input.clearance.reviewFeedback,
        "Correct the returned clearance submission and resubmit it in Requirements."
      ),
      key: "clearance-returned",
      title: "Clearance submission returned",
    });
  }

  if (input.status === "pending_requirements") {
    blockers.push({
      actor: "You",
      detail:
        "Submit all remaining initial requirements in Requirements before deployment clearance.",
      key: "pending-requirements",
      title: "Initial requirements are not complete",
    });
  }

  if (
    input.status === "pending_deployment" &&
    input.clearance.state !== "returned"
  ) {
    blockers.push({
      actor: "OJT adviser",
      detail:
        "Your OJT adviser reviews your clearance submission. Official start and end dates are needed before attendance opens.",
      key: "awaiting-clearance",
      title: "Awaiting deployment clearance",
    });
  }

  if (
    input.status === "active" &&
    !input.clearance.granted &&
    input.clearance.state !== "returned"
  ) {
    blockers.push({
      actor: "OJT adviser",
      detail:
        "Official start and end dates must be confirmed before attendance opens.",
      key: "official-dates-missing",
      title: "Official dates are not confirmed",
    });
  }

  if (input.status === "inactive") {
    blockers.push({
      actor: "OJT adviser",
      detail:
        "Attendance is paused. The authorized reviewer or OJT adviser decides when the hold ends.",
      key: "on-hold",
      title: "Placement on hold",
    });
  }

  if (
    input.clearance.granted &&
    (input.status === "active" ||
      input.status === "pending_completion_review") &&
    input.officialCompletionDate !== null &&
    input.today > input.officialCompletionDate
  ) {
    blockers.push({
      actor: "OJT adviser",
      detail:
        "The authorized placement period ended. Ask your OJT adviser about an extension or transfer.",
      key: "authorized-period-ended",
      title: "Authorized period ended",
    });
  }

  return blockers;
};

const nextActionOf = (input: {
  attendance: RecordsPlacementAttendance;
  clearance: RecordsPlacementClearance;
  stageKey: PlacementStageKey;
  status: string;
}) => {
  if (input.attendance.unlocked) {
    return { href: "/student/time-records", label: "Add time record" };
  }

  if (
    input.clearance.state === "returned" ||
    input.status === "pending_requirements"
  ) {
    return { href: "/student/requirements", label: "Open requirements" };
  }

  if (input.status === "pending_deployment" || input.status === "inactive") {
    return { href: "/student/requirements", label: "View requirements" };
  }

  if (input.stageKey === "cleared_to_start") {
    return { href: "/student/schedule", label: "View schedule" };
  }

  if (input.status === "pending_completion_review") {
    return { href: "/student/requirements", label: "View final requirements" };
  }

  if (
    input.status === "completed" ||
    input.status === "cancelled" ||
    input.status === "terminated"
  ) {
    return { href: "/student/records", label: "View OJT records" };
  }

  return { href: "/student/requirements", label: "View requirements" };
};

export const deriveStudentRecordsPlacementView = (
  facts: StudentRecordsPlacementFacts,
  now: Date
) => {
  const today = manilaDateKey(now);

  const clearanceGranted =
    facts.officialStartDate !== null &&
    facts.officialCompletionDate !== null &&
    facts.status !== "pending_requirements" &&
    facts.status !== "pending_deployment";

  const clearanceState = clearanceStateOf({
    clearanceGranted,
    fact: facts.clearanceSubmission,
    status: facts.status,
  });

  const clearance: RecordsPlacementClearance = {
    granted: clearanceGranted,
    reviewFeedback: facts.clearanceSubmission?.reviewFeedback ?? null,
    reviewedAt: facts.clearanceSubmission?.reviewedAt ?? null,
    revision: facts.clearanceSubmission?.revision ?? null,
    state: clearanceState,
    status: facts.clearanceSubmission?.status ?? null,
    submittedAt: facts.clearanceSubmission?.submittedAt ?? null,
  };

  const stageKey = stageOf({
    clearanceGranted,
    officialStartDate: facts.officialStartDate,
    status: facts.status,
    today,
  });

  const attendance = attendanceOf({
    clearance,
    officialCompletionDate: facts.officialCompletionDate,
    officialStartDate: facts.officialStartDate,
    status: facts.status,
    today,
  });

  const blockers = blockersOf({
    clearance,
    officialCompletionDate: facts.officialCompletionDate,
    officialStartDate: facts.officialStartDate,
    status: facts.status,
    today,
  });

  const targetMinutes =
    facts.requiredHoursSnapshot > 0 ? facts.requiredHoursSnapshot * 60 : null;

  const officialMinutes = facts.approvedMinutes + facts.carryOverMinutes;

  const remainingMinutes =
    targetMinutes === null
      ? null
      : Math.max(0, targetMinutes - officialMinutes);

  const excessMinutes =
    targetMinutes === null ? 0 : Math.max(0, officialMinutes - targetMinutes);

  const progressPercent =
    targetMinutes === null
      ? null
      : Math.min(100, Math.round((officialMinutes / targetMinutes) * 100));

  return {
    adviserName: facts.adviserName,
    attendance,
    blockers,
    carryOverMinutes: facts.carryOverMinutes,
    clearance,
    companyName: facts.companyName,
    completedAt: facts.completedAt,
    confirmedAt: facts.confirmedAt,
    deployedAt: facts.deployedAt,
    endedAt: facts.endedAt,
    endReason: facts.endReason,
    hours: {
      approvedMinutes: facts.approvedMinutes,
      carryOverMinutes: facts.carryOverMinutes,
      excessMinutes,
      officialMinutes,
      pefThresholdMinutes: null,
      pefUnlocked: false,
      pendingMinutes: facts.pendingMinutes,
      progressPercent,
      remainingMinutes,
      targetMinutes,
    },
    id: facts.slug,
    nextAction: nextActionOf({
      attendance,
      clearance,
      stageKey,
      status: facts.status,
    }),
    officialCompletionDate: facts.officialCompletionDate,
    officialStartDate: facts.officialStartDate,
    positionTitle: facts.positionTitle,
    programCode: facts.programCode,
    programName: facts.programName,
    schedule: facts.schedule,
    sectionName: facts.sectionName,
    source: facts.source,
    stageKey,
    stageLabel: placementStageLabels[stageKey],
    status: facts.status,
    supervisorContact: facts.supervisorContact,
    supervisorName: facts.supervisorName,
    today,
    workArrangement: facts.workArrangement,
    workLocation: facts.workLocation,
  } satisfies StudentRecordsPlacementView;
};

const requirementStageLabel = (stage: string) => {
  if (stage === "completion") {
    return "Final requirements";
  }

  if (stage === "during") {
    return "During OJT";
  }

  if (stage === "pre_deployment") {
    return "Before deployment";
  }

  return "Requirement deadline";
};

const weeklyReportStatusLabel = (status: string) => {
  if (status === "approved") {
    return "Approved";
  }

  if (status === "draft") {
    return "Draft";
  }

  if (status === "needs_revision") {
    return "Needs revision";
  }

  if (status === "rejected") {
    return "Rejected";
  }

  if (status === "submitted") {
    return "Submitted";
  }

  return status;
};

const dateKeyToIsoTimestamp = (key: string) =>
  new Date(`${key}T00:00:00.000Z`).toISOString();

export const deriveStudentScheduleView = (
  facts: StudentScheduleFacts,
  now: Date
) => {
  const today = manilaDateKey(now);
  const items: ScheduleItem[] = [];
  const { placement } = facts;

  if (placement !== null) {
    if (
      placement.officialStartDate !== null &&
      placement.officialStartDate >= today
    ) {
      items.push({
        allDay: true,
        at: dateKeyToIsoTimestamp(placement.officialStartDate),
        detail: placement.companyName,
        href: "/student/placement",
        id: `placement-start-${placement.slug}`,
        kind: "placement_start",
        title: "Official start date",
      });
    }

    if (
      placement.officialCompletionDate !== null &&
      placement.officialCompletionDate >= today
    ) {
      items.push({
        allDay: true,
        at: dateKeyToIsoTimestamp(placement.officialCompletionDate),
        detail: placement.companyName,
        href: "/student/placement",
        id: `placement-end-${placement.slug}`,
        kind: "placement_end",
        title: "Official end date",
      });
    }
  }

  for (const requirement of facts.requirementDeadlines) {
    if (requirement.deadline < today) {
      continue;
    }

    items.push({
      allDay: true,
      at: dateKeyToIsoTimestamp(requirement.deadline),
      detail: requirementStageLabel(requirement.stage),
      href: `/student/requirements/${requirement.slug}`,
      id: `requirement-${requirement.slug}`,
      kind: "requirement_deadline",
      title: requirement.name,
    });
  }

  for (const report of facts.weeklyReports) {
    if (report.weekEndDate < today) {
      continue;
    }

    items.push({
      allDay: true,
      at: dateKeyToIsoTimestamp(report.weekEndDate),
      detail: weeklyReportStatusLabel(report.status),
      href: `/student/war/${report.slug}`,
      id: `weekly-report-${report.slug}`,
      kind: "weekly_report",
      title: `Weekly report for week of ${formatDateKey(report.weekStartDate)}`,
    });
  }

  items.sort((left, right) => {
    const diff = Date.parse(left.at) - Date.parse(right.at);

    return diff === 0 ? left.id.localeCompare(right.id) : diff;
  });

  return {
    items,
    placement:
      placement === null
        ? null
        : {
            companyName: placement.companyName,
            officialCompletionDate: placement.officialCompletionDate,
            officialStartDate: placement.officialStartDate,
            slug: placement.slug,
          },
  } satisfies StudentScheduleView;
};
