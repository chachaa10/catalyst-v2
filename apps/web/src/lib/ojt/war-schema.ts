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

const trimmedString = (options: StringOptions = {}) => {
  const checks: SchemaAST.Check<string>[] = [];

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
    const { refine } = options;
    checks.push(Schema.makeFilter((value: string) => refine(value)));
  }

  const base = Schema.String.pipe(
    Schema.decode({
      decode: SchemaGetter.transform((value: string) => value.trim()),
      encode: SchemaGetter.transform((value: string) => value.trim()),
    })
  );

  let result = base;

  for (const check of checks) {
    result = result.pipe(Schema.check(check));
  }

  return result;
};

interface NumberOptions {
  readonly max?: number;
  readonly maxMessage?: string;
  readonly min?: number;
  readonly minMessage?: string;
}

const coercedNumber = (options: NumberOptions = {}) => {
  const checks: readonly [
    SchemaAST.Check<number>,
    ...SchemaAST.Check<number>[],
  ] = [
    Schema.isInt({ message: "Use whole numbers." }),
    ...(options.min === undefined
      ? []
      : [
          Schema.isGreaterThanOrEqualTo(options.min, {
            message: options.minMessage,
          }),
        ]),
    ...(options.max === undefined
      ? []
      : [
          Schema.isLessThanOrEqualTo(options.max, {
            message: options.maxMessage,
          }),
        ]),
  ];

  return Schema.Union([
    Schema.Finite.pipe(Schema.check(...checks)),
    Schema.FiniteFromString.pipe(Schema.check(...checks)),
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
  Schema.withDecodingDefault(Effect.succeed(""))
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

type WarDraftData = (typeof warDraftBaseSchema)["Type"];

const warDraftRefinements = Schema.makeFilter((value: WarDraftData) => {
  const issues: Schema.FilterIssue[] = [];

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

export interface SchemaIssuePair {
  readonly message: string;
  readonly path: readonly PropertyKey[];
}

const formatIssue = SchemaIssue.makeFormatterDefault();

export const schemaIssues = (error: Schema.SchemaError) => {
  const pairs: SchemaIssuePair[] = [];

  const walk = (issue: SchemaIssue.Issue, path: readonly PropertyKey[]) => {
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

      case "Encoding":
      case "Forbidden":
      case "InvalidType":
      case "InvalidValue":
      case "MissingKey":
      case "OneOf":
      case "UnexpectedKey": {
        pairs.push({ message: formatIssue(issue), path });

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
