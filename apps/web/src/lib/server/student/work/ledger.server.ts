import type { Actor } from "@catalyst-v2/core/identity";
import {
  readStudentLedger,
  saveStudentLedger,
} from "@catalyst-v2/core/ojt-records";
import type {
  LedgerDepartmentPeriod,
  LedgerPlacementFacts,
} from "@catalyst-v2/core/ojt-records";
import { Schema } from "effect";

import type {
  LedgerDepartmentPeriodView,
  LedgerFactsView,
  LedgerPageRead,
  LedgerSavedFeedback,
  LedgerView,
} from "#lib/features/student/work/ledger/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
  failureOf,
  previewText,
  rawTextOf,
  rawTextsOf,
} from "./form.server.ts";

export type LedgerOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly failure: {
        readonly error: string;
        readonly fieldErrors?: Record<string, string>;
        readonly intent: string;
      };
      readonly ok: false;
      readonly status: number;
    };

interface CoreLedgerView {
  readonly creditEffectMinutes: number;
  readonly departmentPeriods: readonly LedgerDepartmentPeriod[];
  readonly facts: LedgerPlacementFacts;
  readonly privateDetails: string | null;
  readonly text: string;
}

const mapFacts = (facts: LedgerPlacementFacts) =>
  ({
    adviserName: facts.adviserName,
    companyName: facts.companyName,
    officialStartDate: facts.officialStartDate,
    positionTitle: facts.positionTitle,
    programCode: facts.programCode,
    programName: facts.programName,
    schedule: facts.schedule,
    sectionName: facts.sectionName,
    semesterEndDate: facts.semesterEndDate,
    studentName: facts.studentName,
    studentNumber: facts.studentNumber,
    supervisorName: facts.supervisorName,
  }) satisfies LedgerFactsView;

const mapPeriod = (period: LedgerDepartmentPeriod, index: number) =>
  ({
    department: period.department,
    endedOn: period.endedOn ?? null,
    key: `${index}|${period.department}|${period.startedOn}|${period.endedOn ?? ""}|${period.notes ?? ""}`,
    notes: period.notes ?? null,
    startedOn: period.startedOn,
  }) satisfies LedgerDepartmentPeriodView;

const mapLedger = (ledger: CoreLedgerView) =>
  ({
    creditEffectMinutes: 0,
    departmentPeriods: ledger.departmentPeriods.map(mapPeriod),
    facts: mapFacts(ledger.facts),
    privateDetails: ledger.privateDetails,
  }) satisfies LedgerView;

export const readLedgerPage = async (input: {
  actor: Actor;
  placementId: string;
}) => {
  const result = await runServerEffect(
    readStudentLedger({
      actor: input.actor,
      placementId: input.placementId,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies LedgerPageRead;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies LedgerPageRead;
  }

  return {
    kind: "ready",
    value: mapLedger(result.value),
  } satisfies LedgerPageRead;
};

const dateOnlyString = (message: string) =>
  Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message }),
      Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, { message })
    )
  );

const privateDetailsSchema = Schema.String.pipe(
  Schema.check(
    Schema.isMaxLength(2000, {
      message: "Keep private details to 2000 characters or fewer.",
    })
  )
);

const periodSchema = Schema.Struct({
  department: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message: "Enter the department name." }),
      Schema.isMaxLength(120, {
        message: "Keep the department name to 120 characters.",
      })
    )
  ),
  endedOn: Schema.optional(
    dateOnlyString("Choose a valid department end date.")
  ),
  notes: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMaxLength(500, {
          message: "Keep the department notes to 500 characters.",
        })
      )
    )
  ),
  startedOn: dateOnlyString("Choose a valid department start date."),
});

const periodLabels = {
  department: "department name",
  endedOn: "department end date",
  notes: "department notes",
  startedOn: "department start date",
};

interface PeriodRow {
  department: string;
  endedOn: string;
  notes: string;
  startedOn: string;
}

const rowsFromForm = (formData: FormData) => {
  const departments = rawTextsOf(formData, "department");
  const starts = rawTextsOf(formData, "startedOn");
  const ends = rawTextsOf(formData, "endedOn");
  const notes = rawTextsOf(formData, "notes");

  const count = Math.max(
    departments.length,
    starts.length,
    ends.length,
    notes.length
  );

  const rows: PeriodRow[] = [];

  for (let index = 0; index < count; index += 1) {
    const row = {
      department: (departments[index] ?? "").trim(),
      endedOn: (ends[index] ?? "").trim(),
      notes: (notes[index] ?? "").trim(),
      startedOn: (starts[index] ?? "").trim(),
    };

    if (
      row.department.length === 0 &&
      row.startedOn.length === 0 &&
      row.endedOn.length === 0 &&
      row.notes.length === 0
    ) {
      continue;
    }

    rows.push(row);
  }

  return rows;
};

const rawPeriodOf = (row: PeriodRow) => ({
  department: row.department,
  startedOn: row.startedOn,
  ...(row.endedOn.length > 0 ? { endedOn: row.endedOn } : undefined),
  ...(row.notes.length > 0 ? { notes: row.notes } : undefined),
});

const validatePeriodRow = async (row: PeriodRow, index: number) => {
  const decoded = await runServerEffect(
    Schema.decodeEffect(periodSchema, { errors: "all" })(rawPeriodOf(row))
  );

  if (!decoded.ok) {
    const failure = failureOf(decoded.error, "save", periodLabels);

    const entries = Object.entries(failure.failure.fieldErrors ?? {}).map(
      ([field, message]) => [`${field}_${index}`, message] as const
    );

    return { fieldErrors: Object.fromEntries(entries), period: null };
  }

  const period = decoded.value;
  const endedOn = period.endedOn ?? null;

  if (endedOn !== null && endedOn < period.startedOn) {
    return {
      fieldErrors: {
        [`endedOn_${index}`]:
          "The department end date must fall on or after the start date.",
      },
      period: null,
    };
  }

  return {
    fieldErrors: {},
    period: {
      department: period.department,
      endedOn,
      notes: period.notes ?? null,
      startedOn: period.startedOn,
    },
  };
};

const validatePeriods = async (rows: readonly PeriodRow[]) => {
  const results = await Promise.all(
    rows.map(async (row, index) => await validatePeriodRow(row, index))
  );

  const fieldEntries = results.flatMap((result) =>
    Object.entries(result.fieldErrors)
  );

  return {
    fieldErrors: Object.fromEntries(fieldEntries),
    periods: results.flatMap((result) =>
      result.period === null ? [] : [result.period]
    ),
  };
};

const periodText = (period: LedgerDepartmentPeriodView) =>
  `${period.department} (${period.startedOn} to ${period.endedOn ?? "ongoing"}${period.notes === null ? "" : `, ${previewText(period.notes, 30)}`})`;

const displayText = (value: string | null) => {
  const text = (value ?? "").trim();

  return text.length === 0 ? "(empty)" : previewText(text, 60);
};

const changeLines = (previous: LedgerView, next: LedgerView) => {
  const lines: string[] = [];
  const previousDetails = (previous.privateDetails ?? "").trim();
  const nextDetails = (next.privateDetails ?? "").trim();

  if (previousDetails !== nextDetails) {
    lines.push(
      `Private details: "${displayText(previousDetails)}" → "${displayText(nextDetails)}"`
    );
  }

  const previousPeriods = previous.departmentPeriods;
  const nextPeriods = next.departmentPeriods;
  const count = Math.max(previousPeriods.length, nextPeriods.length);
  let periodLines = 0;

  for (let index = 0; index < count; index += 1) {
    const before = previousPeriods[index];
    const after = nextPeriods[index];

    const beforeText =
      before === undefined ? "(not recorded)" : periodText(before);

    const afterText = after === undefined ? "(removed)" : periodText(after);

    if (beforeText === afterText) {
      continue;
    }

    periodLines += 1;

    if (periodLines <= 6) {
      lines.push(
        `Department period ${index + 1}: ${beforeText} → ${afterText}`
      );
    }
  }

  if (periodLines > 6) {
    lines.push(`…and ${periodLines - 6} more department period changes.`);
  }

  return lines;
};

const saveFailure = (cause: unknown, fallback?: Record<string, string>) => {
  const failure = failureOf(cause, "save");

  return {
    failure: {
      ...failure.failure,
      ...(fallback === undefined ? undefined : { fieldErrors: fallback }),
    },
    ok: false,
    status: failure.status,
  } satisfies LedgerOutcome<LedgerSavedFeedback>;
};

export const saveLedgerFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  placementId: string;
}) => {
  const privateRaw = rawTextOf(input.formData, "privateDetails");

  const decodedDetails = await runServerEffect(
    Schema.decodeEffect(privateDetailsSchema, { errors: "all" })(privateRaw)
  );

  if (!decodedDetails.ok) {
    const failure = failureOf(decodedDetails.error, "save", {
      privateDetails: "private details",
    });

    return {
      failure: failure.failure,
      ok: false,
      status: failure.status,
    } satisfies LedgerOutcome<LedgerSavedFeedback>;
  }

  const rows = rowsFromForm(input.formData);

  if (rows.length > 20) {
    const message = "Add up to 20 department periods.";

    return {
      failure: {
        error: message,
        fieldErrors: { departmentPeriods: message },
        intent: "save",
      },
      ok: false,
      status: 400,
    } satisfies LedgerOutcome<LedgerSavedFeedback>;
  }

  const { fieldErrors, periods } = await validatePeriods(rows);

  if (Object.keys(fieldErrors).length > 0) {
    const [first] = Object.values(fieldErrors);

    return {
      failure: {
        error: first ?? "Check the department periods and try again.",
        fieldErrors,
        intent: "save",
      },
      ok: false,
      status: 400,
    } satisfies LedgerOutcome<LedgerSavedFeedback>;
  }

  const previousResult = await runServerEffect(
    readStudentLedger({
      actor: input.actor,
      placementId: input.placementId,
    })
  );

  if (!previousResult.ok) {
    return saveFailure(previousResult.error);
  }

  const previous = mapLedger(previousResult.value);

  const privateDetails =
    decodedDetails.value.trim().length > 0 ? decodedDetails.value : null;

  const savedResult = await runServerEffect(
    saveStudentLedger({
      actor: input.actor,
      departmentPeriods: periods,
      placementId: input.placementId,
      privateDetails,
    })
  );

  if (!savedResult.ok) {
    return saveFailure(savedResult.error);
  }

  const saved = mapLedger(savedResult.value);
  const changes = changeLines(previous, saved);
  const periodCount = saved.departmentPeriods.length;
  const periodSummary = `${periodCount} department ${periodCount === 1 ? "period" : "periods"}`;
  const unchanged = changes.length === 0;

  return {
    ok: true,
    value: {
      changes,
      text: unchanged
        ? `No Ledger details changed for ${saved.facts.studentName}. The saved details stay at ${periodSummary}. The Ledger adds no official credit.`
        : `Saved private details and ${periodSummary} for ${saved.facts.studentName}. The Ledger adds no official credit.`,
      title: unchanged ? "No changes" : "Ledger details saved",
    },
  } satisfies LedgerOutcome<LedgerSavedFeedback>;
};
