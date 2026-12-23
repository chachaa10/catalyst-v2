import { Data } from "effect";

export type CohortField =
  | "autoActivateAt"
  | "autoCloseAt"
  | "creditCeilingHours"
  | "overrideJustification"
  | "pefThresholdHours"
  | "requiredHours";

export interface CohortFieldIssue {
  readonly field: CohortField;
  readonly message: string;
}

export class CohortError extends Data.TaggedError("CohortError")<{
  readonly code:
    | "CONFLICT"
    | "DATABASE"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "VALIDATION";
  readonly fields?: readonly CohortFieldIssue[] | undefined;
  readonly message: string;
  readonly transient: boolean;
}> {}

export const isCohortError = (value: unknown): value is CohortError =>
  value instanceof CohortError;

export const cohortValidationError = (fields: readonly CohortFieldIssue[]) =>
  new CohortError({
    code: "VALIDATION",
    fields,
    message: fields.map((issue) => issue.message).join(" "),
    transient: false,
  });

export const cohortConflictError = (message: string) =>
  new CohortError({ code: "CONFLICT", message, transient: false });

export const cohortForbiddenError = (message: string) =>
  new CohortError({ code: "FORBIDDEN", message, transient: false });

export const cohortNotFoundError = (message: string) =>
  new CohortError({ code: "NOT_FOUND", message, transient: false });

export const cohortDatabaseError = (message: string) =>
  new CohortError({ code: "DATABASE", message, transient: true });

export interface CohortHoursInput {
  readonly creditCeilingHours: number | null;
  readonly pefThresholdHours: number;
  readonly requiredHours: number;
}

const positiveWhole = (value: number) =>
  Number.isSafeInteger(value) && value > 0;

export const validateCohortHours = (input: CohortHoursInput) => {
  const issues: CohortFieldIssue[] = [];

  if (!positiveWhole(input.requiredHours)) {
    issues.push({
      field: "requiredHours",
      message: "Enter required OJT hours as a positive whole number.",
    });
  }

  if (!positiveWhole(input.pefThresholdHours)) {
    issues.push({
      field: "pefThresholdHours",
      message: "Enter PEF eligibility hours as a positive whole number.",
    });
  } else if (
    positiveWhole(input.requiredHours) &&
    input.pefThresholdHours > input.requiredHours
  ) {
    issues.push({
      field: "pefThresholdHours",
      message: "PEF eligibility hours cannot exceed required OJT hours.",
    });
  }

  if (
    input.creditCeilingHours !== null &&
    !positiveWhole(input.creditCeilingHours)
  ) {
    issues.push({
      field: "creditCeilingHours",
      message:
        "Enter the credit ceiling as a positive whole number or leave it blank.",
    });
  } else if (
    positiveWhole(input.requiredHours) &&
    input.creditCeilingHours !== null &&
    positiveWhole(input.creditCeilingHours) &&
    input.requiredHours > input.creditCeilingHours
  ) {
    issues.push({
      field: "creditCeilingHours",
      message: "Required OJT hours cannot exceed the credit ceiling.",
    });
  }

  return issues.length === 0 ? null : cohortValidationError(issues);
};
