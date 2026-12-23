import { Data } from "effect";

export class StudentEnrollmentRuleError extends Data.TaggedError(
  "StudentEnrollmentRuleError"
)<{
  readonly code: "VALIDATION";
  readonly message: string;
}> {}

export const studentEnrollmentRuleError = (message: string) =>
  new StudentEnrollmentRuleError({ code: "VALIDATION", message });
