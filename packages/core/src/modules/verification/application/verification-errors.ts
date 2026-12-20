import { Predicate } from "effect";

import { VerificationConflictError } from "./errors/conflict";
import {
  VerificationDatabaseError,
  verificationDatabaseError,
} from "./errors/database";
import {
  VerificationForbiddenError,
  verificationForbiddenError,
} from "./errors/forbidden";
import { VerificationNotFoundError } from "./errors/not-found";
import { VerificationValidationError } from "./errors/validation";

export {
  VerificationValidationError,
  verificationValidationError,
} from "./errors/validation";

export type { VerificationValidationReason } from "./errors/validation";

export {
  VerificationForbiddenError,
  verificationForbiddenError,
} from "./errors/forbidden";

export type { VerificationForbiddenReason } from "./errors/forbidden";

export {
  VerificationNotFoundError,
  verificationNotFoundError,
} from "./errors/not-found";

export type { VerificationNotFoundReason } from "./errors/not-found";

export {
  VerificationConflictError,
  verificationConflictError,
} from "./errors/conflict";

export type { VerificationConflictReason } from "./errors/conflict";

export {
  VerificationDatabaseError,
  verificationDatabaseError,
} from "./errors/database";

export type { VerificationDatabaseReason } from "./errors/database";

export type VerificationError =
  | VerificationValidationError
  | VerificationForbiddenError
  | VerificationNotFoundError
  | VerificationConflictError
  | VerificationDatabaseError;

export const isVerificationError = (
  value: unknown
): value is VerificationError =>
  value instanceof VerificationValidationError ||
  value instanceof VerificationForbiddenError ||
  value instanceof VerificationNotFoundError ||
  value instanceof VerificationConflictError ||
  value instanceof VerificationDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const verificationErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? verificationDatabaseError("authorize", cause)
    : verificationForbiddenError("action_not_allowed");
