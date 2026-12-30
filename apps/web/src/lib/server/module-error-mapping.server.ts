import {
  mapAcademicsFailure,
  mapCohortFailure,
  mapOrganizationsFailure,
  mapRequirementsFailure,
} from "./module-error-mapping/academics.server.js";
import {
  mapApplicationFailure,
  mapAuditFailure,
  mapIdentityFailure,
  mapNotificationFailure,
} from "./module-error-mapping/application.server.js";
import {
  mapOjtRecordsFailure,
  mapPlacementFailure,
} from "./module-error-mapping/placements.server.js";
import type { ModuleFailure } from "./module-error-mapping/shared.server.js";
import { hasErrorTag } from "./module-error-mapping/shared.server.js";
import {
  mapDocumentFailure,
  mapInternshipFailure,
  mapReportingFailure,
  mapRequestFailure,
  mapStudentFailure,
  mapVerificationFailure,
} from "./module-error-mapping/students.server.js";

export type { ModuleFailure } from "./module-error-mapping/shared.server.js";

const isCohortError = (
  cause: unknown
): cause is Parameters<typeof mapCohortFailure>[0] =>
  hasErrorTag(cause, ["CohortError"]);

const isAcademicsError = (
  cause: unknown
): cause is Parameters<typeof mapAcademicsFailure>[0] =>
  hasErrorTag(cause, [
    "AcademicsConflictError",
    "AcademicsDatabaseError",
    "AcademicsForbiddenError",
    "AcademicsNotFoundError",
    "AcademicsValidationError",
  ]);

const isRequirementsError = (
  cause: unknown
): cause is Parameters<typeof mapRequirementsFailure>[0] =>
  hasErrorTag(cause, [
    "RequirementsConflictError",
    "RequirementsDatabaseError",
    "RequirementsForbiddenError",
    "RequirementsNotFoundError",
    "RequirementsValidationError",
  ]);

const isOrganizationsError = (
  cause: unknown
): cause is Parameters<typeof mapOrganizationsFailure>[0] =>
  hasErrorTag(cause, [
    "OrganizationsConflictError",
    "OrganizationsDatabaseError",
    "OrganizationsForbiddenError",
    "OrganizationsNotFoundError",
    "OrganizationsValidationError",
  ]);

const isApplicationError = (
  cause: unknown
): cause is Parameters<typeof mapApplicationFailure>[0] =>
  hasErrorTag(cause, [
    "ApplicationConflictError",
    "ApplicationDatabaseError",
    "ApplicationForbiddenError",
    "ApplicationNotFoundError",
    "ApplicationValidationError",
  ]);

const isAuditError = (
  cause: unknown
): cause is Parameters<typeof mapAuditFailure>[0] =>
  hasErrorTag(cause, ["AuditDatabaseError", "AuditForbiddenError"]);

const isNotificationError = (
  cause: unknown
): cause is Parameters<typeof mapNotificationFailure>[0] =>
  hasErrorTag(cause, [
    "NotificationConflictError",
    "NotificationDatabaseError",
    "NotificationForbiddenError",
    "NotificationNotFoundError",
    "NotificationUnavailableError",
    "NotificationValidationError",
  ]);

const isPlacementError = (
  cause: unknown
): cause is Parameters<typeof mapPlacementFailure>[0] =>
  hasErrorTag(cause, [
    "PlacementConflictError",
    "PlacementDatabaseError",
    "PlacementForbiddenError",
    "PlacementNotFoundError",
    "PlacementValidationError",
  ]);

const isOjtRecordsError = (
  cause: unknown
): cause is Parameters<typeof mapOjtRecordsFailure>[0] =>
  hasErrorTag(cause, [
    "OjtRecordsConflictError",
    "OjtRecordsDatabaseError",
    "OjtRecordsForbiddenError",
    "OjtRecordsNotFoundError",
    "OjtRecordsValidationError",
  ]);

const isStudentError = (
  cause: unknown
): cause is Parameters<typeof mapStudentFailure>[0] =>
  hasErrorTag(cause, [
    "ProfileValidationError",
    "StudentConflictError",
    "StudentDatabaseError",
    "StudentForbiddenError",
    "StudentNotFoundError",
    "StudentValidationError",
  ]);

const isInternshipError = (
  cause: unknown
): cause is Parameters<typeof mapInternshipFailure>[0] =>
  hasErrorTag(cause, [
    "InternshipConflictError",
    "InternshipDatabaseError",
    "InternshipForbiddenError",
    "InternshipNotFoundError",
    "InternshipValidationError",
  ]);

const isDocumentError = (
  cause: unknown
): cause is Parameters<typeof mapDocumentFailure>[0] =>
  hasErrorTag(cause, [
    "DocumentConflictError",
    "DocumentDatabaseError",
    "DocumentForbiddenError",
    "DocumentNotFoundError",
    "DocumentValidationError",
    "FileStorageError",
  ]);

const isReportingError = (
  cause: unknown
): cause is Parameters<typeof mapReportingFailure>[0] =>
  hasErrorTag(cause, [
    "ReportingConflictError",
    "ReportingDatabaseError",
    "ReportingForbiddenError",
    "ReportingNotFoundError",
    "ReportingValidationError",
  ]);

const isRequestError = (
  cause: unknown
): cause is Parameters<typeof mapRequestFailure>[0] =>
  hasErrorTag(cause, [
    "RequestConflictError",
    "RequestDatabaseError",
    "RequestForbiddenError",
    "RequestInputValidationError",
    "RequestNotFoundError",
    "RequestValidationError",
  ]);

const isVerificationError = (
  cause: unknown
): cause is Parameters<typeof mapVerificationFailure>[0] =>
  hasErrorTag(cause, [
    "VerificationConflictError",
    "VerificationDatabaseError",
    "VerificationForbiddenError",
    "VerificationNotFoundError",
    "VerificationValidationError",
  ]);

const isIdentityError = (
  cause: unknown
): cause is Parameters<typeof mapIdentityFailure>[0] =>
  hasErrorTag(cause, [
    "IdentityConflictError",
    "IdentityDatabaseError",
    "IdentityForbiddenError",
    "IdentityNotFoundError",
    "IdentityValidationError",
  ]);

const mapAcademicModuleFailure = (cause: unknown) => {
  if (isCohortError(cause)) {
    return mapCohortFailure(cause);
  }

  if (isAcademicsError(cause)) {
    return mapAcademicsFailure(cause);
  }

  if (isRequirementsError(cause)) {
    return mapRequirementsFailure(cause);
  }

  if (isOrganizationsError(cause)) {
    return mapOrganizationsFailure(cause);
  }

  return null;
};

const mapModuleFailureImpl = (cause: unknown) => {
  const academic = mapAcademicModuleFailure(cause);

  if (academic !== null) {
    return academic;
  }

  if (isApplicationError(cause)) {
    return mapApplicationFailure(cause);
  }

  if (isAuditError(cause)) {
    return mapAuditFailure(cause);
  }

  if (isNotificationError(cause)) {
    return mapNotificationFailure(cause);
  }

  if (isPlacementError(cause)) {
    return mapPlacementFailure(cause);
  }

  if (isOjtRecordsError(cause)) {
    return mapOjtRecordsFailure(cause);
  }

  if (isStudentError(cause)) {
    return mapStudentFailure(cause);
  }

  if (isInternshipError(cause)) {
    return mapInternshipFailure(cause);
  }

  if (isDocumentError(cause)) {
    return mapDocumentFailure(cause);
  }

  if (isReportingError(cause)) {
    return mapReportingFailure(cause);
  }

  if (isRequestError(cause)) {
    return mapRequestFailure(cause);
  }

  if (isVerificationError(cause)) {
    return mapVerificationFailure(cause);
  }

  if (isIdentityError(cause)) {
    return mapIdentityFailure(cause);
  }

  return null;
};

export const mapModuleFailure: (cause: unknown) => ModuleFailure | null =
  mapModuleFailureImpl;
