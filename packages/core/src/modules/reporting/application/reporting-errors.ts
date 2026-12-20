import { Predicate } from "effect";

import { ReportingConflictError } from "./errors/conflict";
import {
  ReportingDatabaseError,
  reportingDatabaseError,
} from "./errors/database";
import {
  ReportingForbiddenError,
  reportingForbiddenError,
} from "./errors/forbidden";
import { ReportingNotFoundError } from "./errors/not-found";
import { ReportingValidationError } from "./errors/validation";

export {
  ReportingValidationError,
  reportingValidationError,
} from "./errors/validation";

export type { ReportingValidationReason } from "./errors/validation";

export {
  ReportingForbiddenError,
  reportingForbiddenError,
} from "./errors/forbidden";

export type { ReportingForbiddenReason } from "./errors/forbidden";

export {
  ReportingNotFoundError,
  reportingNotFoundError,
} from "./errors/not-found";

export type { ReportingNotFoundReason } from "./errors/not-found";

export {
  ReportingConflictError,
  reportingConflictError,
} from "./errors/conflict";

export type { ReportingConflictReason } from "./errors/conflict";

export {
  ReportingDatabaseError,
  reportingDatabaseError,
} from "./errors/database";

export type { ReportingDatabaseReason } from "./errors/database";

export type ReportingError =
  | ReportingValidationError
  | ReportingForbiddenError
  | ReportingNotFoundError
  | ReportingConflictError
  | ReportingDatabaseError;

export const isReportingError = (value: unknown): value is ReportingError =>
  value instanceof ReportingValidationError ||
  value instanceof ReportingForbiddenError ||
  value instanceof ReportingNotFoundError ||
  value instanceof ReportingConflictError ||
  value instanceof ReportingDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const reportingErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? reportingDatabaseError("authorize", cause)
    : reportingForbiddenError("action_not_allowed");
