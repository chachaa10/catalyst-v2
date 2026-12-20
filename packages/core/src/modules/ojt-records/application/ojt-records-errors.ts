import { Predicate } from "effect";

import { OjtRecordsConflictError } from "./errors/conflict";
import {
  OjtRecordsDatabaseError,
  ojtRecordsDatabaseError,
} from "./errors/database";
import {
  OjtRecordsForbiddenError,
  ojtRecordsForbiddenError,
} from "./errors/forbidden";
import { OjtRecordsNotFoundError } from "./errors/not-found";
import { OjtRecordsValidationError } from "./errors/validation";

export {
  OjtRecordsConflictError,
  ojtRecordsConflictError,
} from "./errors/conflict";

export type { OjtRecordsConflictReason } from "./errors/conflict";

export {
  OjtRecordsDatabaseError,
  ojtRecordsDatabaseError,
} from "./errors/database";

export type { OjtRecordsDatabaseReason } from "./errors/database";

export {
  OjtRecordsForbiddenError,
  ojtRecordsForbiddenError,
} from "./errors/forbidden";

export type { OjtRecordsForbiddenReason } from "./errors/forbidden";

export {
  OjtRecordsNotFoundError,
  ojtRecordsNotFoundError,
} from "./errors/not-found";

export type { OjtRecordsNotFoundReason } from "./errors/not-found";

export {
  OjtRecordsValidationError,
  ojtRecordsValidationError,
} from "./errors/validation";

export type {
  OjtRecordsValidationIssue,
  OjtRecordsValidationReason,
} from "./errors/validation";

export type OjtRecordsError =
  | OjtRecordsValidationError
  | OjtRecordsNotFoundError
  | OjtRecordsForbiddenError
  | OjtRecordsConflictError
  | OjtRecordsDatabaseError;

export const isOjtRecordsError = (value: unknown): value is OjtRecordsError =>
  value instanceof OjtRecordsValidationError ||
  value instanceof OjtRecordsNotFoundError ||
  value instanceof OjtRecordsForbiddenError ||
  value instanceof OjtRecordsConflictError ||
  value instanceof OjtRecordsDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const ojtRecordsErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? ojtRecordsDatabaseError("authorize", cause)
    : ojtRecordsForbiddenError("action_not_allowed");
