import {
  overlapsAnyTerm,
  termIdentityFor,
  termOverlapMessage,
  termRangeTooShort,
  termRangeTooShortMessage,
} from "@catalyst-v2/core/academics-client";
import type {
  TermDateRange,
  TermSemester,
} from "@catalyst-v2/core/academics-client";

import { toneForStatus } from "#lib/components/shared/status-tone.ts";
import type { StatusTone } from "#lib/components/shared/types.ts";

import {
  formatCount,
  formatDate,
  formatDateTime,
  formatStatus,
  matchCount,
} from "./format.ts";
import type {
  ArchiveConfirmation,
  BaseTableColumn,
} from "./presentation-types.ts";

export interface TermOption {
  label: string;
  value: string;
}

export interface TermSemesterOption {
  label: string;
  value: TermSemester;
}

export const termSemesterOptions: TermSemesterOption[] = [
  { label: "First Semester", value: "first" },
  { label: "Second Semester", value: "second" },
  { label: "Mid Year", value: "summer" },
];

export const termCreateStateOptions: TermOption[] = [
  { label: "Planned", value: "planned" },
];

export const termEditStateOptions: TermOption[] = [
  { label: "Planned", value: "planned" },
  { label: "Active", value: "active" },
  { label: "Closed", value: "closed" },
];

export const termArchiveOptions: readonly TermOption[] = [
  { label: "Not archived", value: "" },
  { label: "Archived", value: "archived" },
  { label: "All", value: "all" },
];

export const termStateFilterOptions: readonly TermOption[] = [
  { label: "All states", value: "" },
  { label: "Planned", value: "planned" },
  { label: "Active", value: "active" },
  { label: "Closed", value: "closed" },
];

export interface TermListRow {
  archived: boolean;
  code: string;
  courseCount: number;
  endsAt: string;
  id: string;
  name: string;
  sectionCount: number;
  startsAt: string;
  state: string;
  studentCount: number;
}

export interface TermDetailFact extends TermListRow {
  createdAt: string;
  endsDate: string;
  semester: TermSemester;
  startsDate: string;
  updatedAt: string;
}

export type TermTableColumn<Row> = BaseTableColumn<Row>;

export interface TermStatusBadge {
  label: string;
  tone: StatusTone;
}

export const termStatusBadge = (term: { archived: boolean; state: string }) => {
  const label = term.archived ? "Archived" : formatStatus(term.state);

  const badge: TermStatusBadge = {
    label,
    tone: term.archived ? "neutral" : toneForStatus(label),
  };

  return badge;
};

export const termListColumns: readonly TermTableColumn<TermListRow>[] = [
  { id: "name", label: "Name", value: (term) => term.name },
  { id: "code", label: "Code", value: (term) => term.code },
  {
    id: "state",
    label: "State",
    value: (term) => termStatusBadge(term).label,
  },
  { id: "starts", label: "Starts", value: (term) => formatDate(term.startsAt) },
  { id: "ends", label: "Ends", value: (term) => formatDate(term.endsAt) },
  {
    align: "right",
    id: "sections",
    label: "Sections",
    value: (term) => term.sectionCount,
  },
  {
    align: "right",
    id: "courses",
    label: "Courses",
    value: (term) => term.courseCount,
  },
  {
    align: "right",
    id: "students",
    label: "Students",
    value: (term) => term.studentCount,
  },
];

export type TermListCell =
  | { href: string; kind: "link"; text: string }
  | { kind: "badge"; label: string; tone: StatusTone }
  | { kind: "none" }
  | { kind: "numeric"; text: string }
  | { kind: "tabular"; text: string }
  | { kind: "text"; text: string };

export const termListCell = (term: TermListRow, columnId: string) => {
  switch (columnId) {
    case "name": {
      return {
        href: `/admin/terms/${term.id}`,
        kind: "link",
        text: term.name,
      } satisfies TermListCell;
    }

    case "code": {
      return { kind: "text", text: term.code } satisfies TermListCell;
    }

    case "state": {
      const badge = termStatusBadge(term);

      return {
        kind: "badge",
        label: badge.label,
        tone: badge.tone,
      } satisfies TermListCell;
    }

    case "starts": {
      return {
        kind: "tabular",
        text: formatDate(term.startsAt),
      } satisfies TermListCell;
    }

    case "ends": {
      return {
        kind: "tabular",
        text: formatDate(term.endsAt),
      } satisfies TermListCell;
    }

    case "sections": {
      return {
        kind: "numeric",
        text: formatCount(term.sectionCount, "section"),
      } satisfies TermListCell;
    }

    case "courses": {
      return {
        kind: "numeric",
        text: formatCount(term.courseCount, "course"),
      } satisfies TermListCell;
    }

    case "students": {
      return {
        kind: "numeric",
        text: formatCount(term.studentCount, "student"),
      } satisfies TermListCell;
    }

    default: {
      return { kind: "none" } satisfies TermListCell;
    }
  }
};

export interface TermListFilterValues {
  state: string;
}

export interface TermListView {
  archiveOptions: readonly TermOption[];
  filter: TermListFilterValues;
  hasActiveFilters: boolean;
  stateOptions: readonly TermOption[];
}

export const termFilterValues = (input: { state: string }) =>
  ({ state: input.state }) satisfies TermListFilterValues;

export const hasTermListFilters = (filter: TermListFilterValues) =>
  Boolean(filter.state);

export const syncTermFilterValues = (
  current: TermListFilterValues,
  next: TermListFilterValues
) => (current.state === next.state ? current : { ...next });

export const termListView = (input: { state: string }) => {
  const filter = termFilterValues(input);

  return {
    archiveOptions: termArchiveOptions,
    filter,
    hasActiveFilters: hasTermListFilters(filter),
    stateOptions: termStateFilterOptions,
  };
};

export const termListResultLabel = (total: number) => matchCount(total, "term");

export interface TermFormValues {
  endsAt: string;
  semester: string;
  startsAt: string;
  state: string;
}

export const initialTermCreateValues = () => {
  const values: TermFormValues = {
    endsAt: "",
    semester: "first",
    startsAt: "",
    state: "planned",
  };

  return values;
};

export const initialTermDetailValues = (term: TermDetailFact | null) => {
  const values: TermFormValues = {
    endsAt: term?.endsDate ?? "",
    semester: term?.semester ?? "first",
    startsAt: term?.startsDate ?? "",
    state: term?.state ?? "",
  };

  return values;
};

export interface TermFormErrorMessage {
  id?: string;
  message: string;
}

export interface TermFormModelInput {
  excludeTermId?: string | undefined;
  fieldErrors?: Record<string, string> | undefined;
  mode: "create" | "edit";
  submittedValues?: Record<string, string> | undefined;
  termRanges: readonly TermDateRange[];
  values: TermFormValues;
}

export interface TermFormModel {
  dateErrorId: string | null;
  endsAtError: TermFormErrorMessage | null;
  identity: ReturnType<typeof termIdentityFor>;
  identityPlaceholder: string;
  overlapError: boolean;
  rangeTooShort: boolean;
  semesterError: string | undefined;
  startsAtError: string | undefined;
  stateError: string | undefined;
  submitDisabled: boolean;
  validSemester: TermSemester | undefined;
}

const optionValueIsValid = (
  value: string,
  options: readonly { value: string }[]
) => value === "" || options.some((option) => option.value === value);

export const sanitizeTermFormValues = (
  values: TermFormValues,
  stateOptions: readonly TermOption[]
) => {
  const semesterValid = optionValueIsValid(
    values.semester,
    termSemesterOptions
  );

  const stateValid = optionValueIsValid(values.state, stateOptions);

  if (semesterValid && stateValid) {
    return values;
  }

  return {
    ...values,
    semester: semesterValid ? values.semester : "",
    state: stateValid ? values.state : "",
  };
};

const fieldValueOf = (values: TermFormValues, field: string) => {
  const entries: readonly (readonly [string, string])[] = [
    ["endsAt", values.endsAt],
    ["semester", values.semester],
    ["startsAt", values.startsAt],
    ["state", values.state],
  ];

  return entries.find(([name]) => name === field)?.[1];
};

const visibleFieldErrors = (
  fieldErrors: Record<string, string> | undefined,
  submittedValues: Record<string, string> | undefined,
  values: TermFormValues
) =>
  fieldErrors === undefined
    ? undefined
    : Object.fromEntries(
        Object.entries(fieldErrors).filter(([field]) => {
          if (submittedValues === undefined) {
            return true;
          }

          const submitted = submittedValues[field];

          return (
            submitted === undefined || submitted === fieldValueOf(values, field)
          );
        })
      );

const endsAtErrorFor = (
  rangeTooShort: boolean,
  overlapError: boolean,
  fieldError: string | undefined
) => {
  if (rangeTooShort) {
    return {
      id: "endsAt-range-error",
      message: termRangeTooShortMessage,
    } satisfies TermFormErrorMessage;
  }

  if (overlapError) {
    return {
      id: "endsAt-overlap-error",
      message: termOverlapMessage,
    } satisfies TermFormErrorMessage;
  }

  if (fieldError === undefined) {
    return null;
  }

  return { message: fieldError } satisfies TermFormErrorMessage;
};

const dateErrorIdFor = (rangeTooShort: boolean, overlapError: boolean) => {
  if (rangeTooShort) {
    return "endsAt-range-error";
  }

  if (overlapError) {
    return "endsAt-overlap-error";
  }

  return null;
};

const identityPlaceholderFor = (
  mode: "create" | "edit",
  hasSemester: boolean
) => {
  if (mode === "create") {
    return hasSemester
      ? "Enter a start date to preview the term name"
      : "Choose a semester to preview the term name";
  }

  return hasSemester
    ? "Enter a valid start date to preview the term name."
    : "Choose a semester to preview the term name.";
};

export const termFormModel = (input: TermFormModelInput) => {
  const { values } = input;

  const validSemester = termSemesterOptions.find(
    (option) => option.value === values.semester
  )?.value;

  const identity =
    validSemester === undefined
      ? null
      : termIdentityFor(values.startsAt, validSemester);

  const rangeTooShort =
    values.startsAt !== "" &&
    values.endsAt !== "" &&
    termRangeTooShort(values.startsAt, values.endsAt);

  const overlapError = overlapsAnyTerm(
    values.startsAt,
    values.endsAt,
    input.termRanges,
    input.excludeTermId
  );

  const fieldErrors = visibleFieldErrors(
    input.fieldErrors,
    input.submittedValues,
    values
  );

  const model: TermFormModel = {
    dateErrorId: dateErrorIdFor(rangeTooShort, overlapError),
    endsAtError: endsAtErrorFor(
      rangeTooShort,
      overlapError,
      fieldErrors?.["endsAt"]
    ),
    identity,
    identityPlaceholder: identityPlaceholderFor(
      input.mode,
      validSemester !== undefined
    ),
    overlapError,
    rangeTooShort,
    semesterError: fieldErrors?.["semester"],
    startsAtError: fieldErrors?.["startsAt"],
    stateError: fieldErrors?.["state"],
    submitDisabled: rangeTooShort,
    validSemester,
  };

  return model;
};

export interface TermDetailHeading {
  description: string;
  pageTitle: string;
  title: string;
}

export const termDetailHeading = (term: TermDetailFact | null) => {
  if (term === null) {
    return {
      description: "Term details did not load.",
      pageTitle: "Term · Catalyst",
      title: "Term",
    } satisfies TermDetailHeading;
  }

  return {
    description: `${term.code} · ${formatDate(term.startsAt)} to ${formatDate(term.endsAt)}.`,
    pageTitle: `${term.name} · Catalyst`,
    title: term.name,
  } satisfies TermDetailHeading;
};

export interface TermDetailSummary {
  courseCountLabel: string;
  createdUpdatedLabel: string;
  sectionCountLabel: string;
  status: TermStatusBadge;
  studentCountLabel: string;
}

export const termDetailSummary = (term: TermDetailFact) => {
  const summary: TermDetailSummary = {
    courseCountLabel: formatCount(term.courseCount, "course"),
    createdUpdatedLabel: `Created ${formatDateTime(term.createdAt)}. Updated ${formatDateTime(term.updatedAt)}.`,
    sectionCountLabel: formatCount(term.sectionCount, "section"),
    status: termStatusBadge(term),
    studentCountLabel: formatCount(term.studentCount, "student"),
  };

  return summary;
};

export type TermArchiveConfirmation = ArchiveConfirmation;

export const termArchiveConfirmation = (archived: boolean) =>
  (archived
    ? {
        action: "?/restore",
        description: "The term returns to active lists.",
        label: "Restore term",
        reasonLabel: "Reason",
        reasonRequired: false,
        submitLabel: "Restore term",
        title: "Restore this term?",
        variant: "default",
      }
    : {
        action: "?/archive",
        description: "The term leaves active lists. You can restore it later.",
        label: "Archive term",
        reasonLabel: "Reason",
        reasonRequired: true,
        submitLabel: "Archive term",
        title: "Archive this term?",
        variant: "destructive",
      }) satisfies TermArchiveConfirmation;

export const termCreateSubmitLabel = (busy: boolean) =>
  busy ? "Creating term…" : "Create term";

export const termUpdateSubmitLabel = (busy: boolean) =>
  busy ? "Saving term…" : "Save term";

export const termStateSubmitLabel = (busy: boolean) =>
  busy ? "Setting state…" : "Set state";

export interface CohortSettingFact {
  readonly configured?: boolean;
  readonly creditCeilingHours: number | null;
  readonly id: string;
  readonly locked: boolean;
  readonly overrideJustification: string | null;
  readonly pefThresholdHours: number;
  readonly programCode: string;
  readonly programId: string;
  readonly requiredHours: number;
}

export const cohortLockLabel = (locked: boolean) =>
  locked ? "Locked" : "Unlocked";

export const cohortHoursSummary = (setting: CohortSettingFact) =>
  setting.configured === false
    ? `${setting.programCode}: not configured yet`
    : `${setting.programCode}: PEF ${setting.pefThresholdHours}, required ${setting.requiredHours}, ceiling ${setting.creditCeilingHours ?? "none"}`;

export const termTransitionSubmitLabel = (busy: boolean) =>
  busy ? "Saving schedule…" : "Save schedule";

export const termOverrideSubmitLabel = (busy: boolean) =>
  busy ? "Overriding state…" : "Override state";

export const termCopySubmitLabel = (busy: boolean) =>
  busy ? "Copying setup…" : "Copy setup";

export const termLockSubmitLabel = (busy: boolean) =>
  busy ? "Locking cohorts…" : "Lock cohort hours";
