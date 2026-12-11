// Spike: Zod -> Effect Schema migration tactics (see spike report).
// Patterns proven here: trim transforms, coerce via Union(Number,
// NumberFromString), checks with annotated messages, superRefine via
// makeFilter {path, issue}, decoding defaults, Schema.Type for z.infer.
import { Effect, Schema, SchemaGetter, SchemaIssue } from "effect";
import type * as SchemaAST from "effect/SchemaAST";

import { maxRangesPerDay, parseDayRanges } from "./war-ranges.js";
import { isValidIsoDate } from "./week.js";

interface StringOptions {
  readonly max?: number;
  readonly maxMessage?: string;
  readonly min?: number;
  readonly minMessage?: string;
  readonly refine?: (value: string) => true | string;
}

// Schema.check wants a non-empty tuple; collect then cast once here.
const checkTuple = <T>(
  checks: ReadonlyArray<SchemaAST.Check<T>>
): readonly [SchemaAST.Check<T>, ...Array<SchemaAST.Check<T>>] =>
  checks as readonly [
    SchemaAST.Check<T>,
    ...Array<SchemaAST.Check<T>>,
  ];

const trimmedString = (options: StringOptions = {}) => {
  const checks: Array<SchemaAST.Check<string>> = [];

  if (options.min !== undefined) {
    checks.push(
      Schema.isMinLength(options.min, { message: options.minMessage })
    );
  }

  if (options.max !== undefined) {
    checks.push(
      Schema.isMaxLength(options.max, { message: options.maxMessage })
    );
  }

  if (options.refine !== undefined) {
    const refine = options.refine;
    checks.push(Schema.makeFilter((value: string) => refine(value)));
  }

  const base = Schema.String.pipe(
    Schema.decode({
      decode: SchemaGetter.transform((value: string) => value.trim()),
      encode: SchemaGetter.transform((value: string) => value.trim()),
    })
  );

  return checks.length > 0
    ? base.pipe(Schema.check(...checkTuple(checks)))
    : base;
};

interface NumberOptions {
  readonly max?: number;
  readonly maxMessage?: string;
  readonly min?: number;
  readonly minMessage?: string;
}

// z.coerce.number(): accepts numbers and numeric strings (form data).
const coercedNumber = (options: NumberOptions = {}) => {
  const checks: Array<SchemaAST.Check<number>> = [
    Schema.isInt({ message: "Use whole numbers." }),
  ];

  if (options.min !== undefined) {
    checks.push(
      Schema.isGreaterThanOrEqualTo(options.min, {
        message: options.minMessage,
      })
    );
  }

  if (options.max !== undefined) {
    checks.push(
      Schema.isLessThanOrEqualTo(options.max, {
        message: options.maxMessage,
      })
    );
  }

  const tuple = checkTuple(checks);

  return Schema.Union([
    Schema.Number.pipe(Schema.check(...tuple)),
    Schema.NumberFromString.pipe(Schema.check(...tuple)),
  ]);
};

const timeRangeSchema = Schema.Struct({
  end: trimmedString({ max: 5, maxMessage: "Use a time like 08:30." }),
  start: trimmedString({ max: 5, maxMessage: "Use a time like 08:30." }),
});

const warDaySchema = Schema.Struct({
  accomplishments: trimmedString({
    max: 2000,
    maxMessage: "Keep the task under 2000 characters.",
  }),
  hours: coercedNumber({
    max: 24,
    maxMessage: "A day cannot hold more than 24 hours.",
    min: 0,
    minMessage: "Hours cannot be negative.",
  }),
  minutes: coercedNumber({
    max: 59,
    maxMessage: "Use 0 to 59 minutes.",
    min: 0,
    minMessage: "Minutes cannot be negative.",
  }),
  timeRanges: Schema.Array(timeRangeSchema).pipe(
    Schema.check(
      Schema.isMaxLength(maxRangesPerDay, {
        message: `Keep to ${maxRangesPerDay} ranges a day.`,
      })
    )
  ),
});

export type WarDayInput = (typeof warDaySchema)["Type"];

const netMinutesOf = (day: WarDayInput) => day.hours * 60 + day.minutes;

const weekNumber = () =>
  coercedNumber({
    max: 52,
    maxMessage: "A term holds 52 weeks at most.",
    min: 1,
    minMessage: "Start at week 1.",
  });

const isoDate = (message: string) =>
  trimmedString({
    refine: (value) => isValidIsoDate(value) || message,
  });

const reportIdField = trimmedString().pipe(
  Schema.withDecodingDefault(
    Effect.succeed("") as Effect.Effect<string, Schema.SchemaError>
  )
);

const warDraftBaseSchema = Schema.Struct({
  department: trimmedString({
    max: 120,
    maxMessage: "Keep the department under 120 characters.",
  }),
  days: Schema.Array(warDaySchema).pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(7))
  ),
  reportId: reportIdField,
  supervisorContact: trimmedString({
    max: 160,
    maxMessage: "Keep the contact under 160 characters.",
  }),
  supervisorName: trimmedString({
    max: 160,
    maxMessage: "Keep the name under 160 characters.",
    min: 1,
    minMessage: "Add the supervisor name.",
  }),
  weekEnd: isoDate("Pick the week end."),
  weekNumber: weekNumber(),
  weekStart: isoDate("Pick the week start."),
});

type WarDraftShape = (typeof warDraftBaseSchema)["Type"];

// superRefine equivalent: makeFilter returning {path, issue} entries.
const warDraftRefinements = Schema.makeFilter((value: WarDraftShape) => {
  const issues: Array<Schema.FilterIssue> = [];

  for (const [index, day] of value.days.entries()) {
    const ranges = parseDayRanges(day.timeRanges);

    if (ranges.ok) {
      continue;
    }

    const [issue] = ranges.issues;
    issues.push({
      issue: issue?.message ?? "Check the time ranges of this day.",
      path: ["days", index, "timeRanges"],
    });
  }

  const filled = value.days.filter((day) => netMinutesOf(day) > 0);

  if (filled.length === 0) {
    issues.push({
      issue: "Add the net hours for at least one day.",
      path: ["days"],
    });
    return issues;
  }

  const missingText = value.days.find(
    (day) => netMinutesOf(day) > 0 && day.accomplishments.length === 0
  );

  if (missingText) {
    issues.push({
      issue: "Describe the work for each day that has hours.",
      path: ["days"],
    });
  }

  return issues.length > 0 ? issues : undefined;
});

export const warDraftSchema = warDraftBaseSchema.pipe(
  Schema.check(warDraftRefinements)
);

export type WarDraftInput = (typeof warDraftSchema)["Type"];

export const signedWarSchema = Schema.Struct({
  reportId: reportIdField,
  weekEnd: isoDate("Pick the week end."),
  weekNumber: weekNumber(),
  weekStart: isoDate("Pick the week start."),
});

export type SignedWarInput = (typeof signedWarSchema)["Type"];

export const narrativeSchema = Schema.Struct({
  acknowledged: Schema.Boolean.pipe(
    Schema.check(
      Schema.makeFilter((value: boolean) =>
        value ? true : "Confirm that the report holds every attachment."
      )
    )
  ),
});

export type NarrativeInput = (typeof narrativeSchema)["Type"];

// Flatten an Effect SchemaError tree into Zod-issue-shaped pairs so
// existing error-rendering code (draftErrors etc.) can migrate mechanically.
export interface SchemaIssuePair {
  readonly message: string;
  readonly path: ReadonlyArray<PropertyKey>;
}

const formatIssue = SchemaIssue.makeFormatterDefault();

export const schemaIssues = (
  error: Schema.SchemaError
): Array<SchemaIssuePair> => {
  const pairs: Array<SchemaIssuePair> = [];

  const walk = (
    issue: SchemaIssue.Issue,
    path: ReadonlyArray<PropertyKey>
  ): void => {
    switch (issue._tag) {
      case "Pointer": {
        walk(issue.issue, [...path, ...issue.path]);
        break;
      }
      case "Filter": {
        walk(issue.issue, path);
        break;
      }
      case "Composite": {
        for (const child of issue.issues) {
          walk(child, path);
        }
        break;
      }
      case "AnyOf": {
        for (const child of issue.issues) {
          walk(child, path);
        }
        break;
      }
      default: {
        pairs.push({ message: formatIssue(issue), path });
      }
    }
  };

  walk(error.issue, []);

  return pairs;
};
