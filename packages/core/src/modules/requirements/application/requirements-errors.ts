import { isDatabaseIdentityFailure } from "@core/shared/errors";

import { RequirementsConflictError } from "./errors/conflict";
import {
  RequirementsDatabaseError,
  requirementsDatabaseError,
} from "./errors/database";
import {
  RequirementsForbiddenError,
  requirementsForbiddenError,
} from "./errors/forbidden";
import { RequirementsNotFoundError } from "./errors/not-found";
import { RequirementsValidationError } from "./errors/validation";

export {
  RequirementsConflictError,
  requirementsConflictError,
} from "./errors/conflict";

export type { RequirementsConflictReason } from "./errors/conflict";

export {
  RequirementsDatabaseError,
  requirementsDatabaseError,
} from "./errors/database";

export type { RequirementsDatabaseReason } from "./errors/database";

export {
  RequirementsForbiddenError,
  requirementsForbiddenError,
} from "./errors/forbidden";

export type { RequirementsForbiddenReason } from "./errors/forbidden";

export {
  RequirementsNotFoundError,
  requirementsNotFoundError,
} from "./errors/not-found";

export type { RequirementsNotFoundReason } from "./errors/not-found";

export {
  RequirementsValidationError,
  requirementsValidationError,
} from "./errors/validation";

export type {
  RequirementsValidationFields,
  RequirementsValidationReason,
} from "./errors/validation";

export type RequirementsError =
  | RequirementsValidationError
  | RequirementsNotFoundError
  | RequirementsForbiddenError
  | RequirementsConflictError
  | RequirementsDatabaseError;

export const isRequirementsError = (
  value: unknown
): value is RequirementsError =>
  value instanceof RequirementsValidationError ||
  value instanceof RequirementsNotFoundError ||
  value instanceof RequirementsForbiddenError ||
  value instanceof RequirementsConflictError ||
  value instanceof RequirementsDatabaseError;

export const requirementsErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? requirementsDatabaseError("authorize", cause)
    : requirementsForbiddenError("action_not_allowed");
