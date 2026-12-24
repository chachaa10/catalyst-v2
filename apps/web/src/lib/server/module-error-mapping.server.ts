import { isAcademicsError, isCohortError } from "@catalyst-v2/core/academics";
import { isApplicationError } from "@catalyst-v2/core/applications";
import { isAuditError } from "@catalyst-v2/core/audit";
import { isDocumentError } from "@catalyst-v2/core/documents";
import { isIdentityError } from "@catalyst-v2/core/identity";
import { isInternshipError } from "@catalyst-v2/core/internships";
import { isNotificationError } from "@catalyst-v2/core/notifications";
import { isOjtRecordsError } from "@catalyst-v2/core/ojt-records";
import { isOrganizationsError } from "@catalyst-v2/core/organizations";
import { isPlacementError } from "@catalyst-v2/core/placements";
import { isReportingError } from "@catalyst-v2/core/reporting";
import { isRequestError } from "@catalyst-v2/core/requests";
import { isRequirementsError } from "@catalyst-v2/core/requirements";
import { isStudentError } from "@catalyst-v2/core/students";
import { isVerificationError } from "@catalyst-v2/core/verification";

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
import {
  mapDocumentFailure,
  mapInternshipFailure,
  mapReportingFailure,
  mapRequestFailure,
  mapStudentFailure,
  mapVerificationFailure,
} from "./module-error-mapping/students.server.js";

export type { ModuleFailure } from "./module-error-mapping/shared.server.js";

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
