import { ProfileValidationError } from "@core/modules/students/domain/profile";
import { isDatabaseIdentityFailure } from "@core/shared/errors";

import { StudentConflictError } from "./errors/conflict";
import { StudentDatabaseError, studentDatabaseError } from "./errors/database";
import {
  StudentForbiddenError,
  studentForbiddenError,
} from "./errors/forbidden";
import { StudentNotFoundError } from "./errors/not-found";
import { StudentValidationError } from "./errors/validation";

export {
  StudentValidationError,
  studentValidationError,
} from "./errors/validation";

export type { StudentValidationReason } from "./errors/validation";

export {
  StudentForbiddenError,
  studentForbiddenError,
} from "./errors/forbidden";

export type { StudentForbiddenReason } from "./errors/forbidden";

export { StudentNotFoundError, studentNotFoundError } from "./errors/not-found";

export type { StudentNotFoundReason } from "./errors/not-found";

export { StudentConflictError, studentConflictError } from "./errors/conflict";

export type { StudentConflictReason } from "./errors/conflict";

export { StudentDatabaseError, studentDatabaseError } from "./errors/database";

export type { StudentDatabaseReason } from "./errors/database";

export type StudentError =
  | ProfileValidationError
  | StudentValidationError
  | StudentForbiddenError
  | StudentNotFoundError
  | StudentConflictError
  | StudentDatabaseError;

export const isStudentError = (value: unknown): value is StudentError =>
  value instanceof ProfileValidationError ||
  value instanceof StudentValidationError ||
  value instanceof StudentForbiddenError ||
  value instanceof StudentNotFoundError ||
  value instanceof StudentConflictError ||
  value instanceof StudentDatabaseError;

export const studentErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? studentDatabaseError("authorize", cause)
    : studentForbiddenError("action_not_allowed");
