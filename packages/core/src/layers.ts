import type { Database } from "@catalyst-v2/db";
import { Layer } from "effect";

import { AcademicsLayer } from "./modules/academics/academics.layer";
import type { AcademicsRepository } from "./modules/academics/application/ports/academics-repository";
import type { AuditRepository } from "./modules/audit/application/ports/audit-repository";
import { AuditLayer } from "./modules/audit/audit.layer";
import type { DenialAuditWriter } from "./modules/identity/application/ports/denial-audit-writer";
import type { IdentityRepository } from "./modules/identity/application/ports/identity-repository";
import { IdentityLayer } from "./modules/identity/identity.layer";
import type { InternshipsRepository } from "./modules/internships/application/ports/internships-repository";
import { InternshipsLayer } from "./modules/internships/internships.layer";
import type { NotificationsRepository } from "./modules/notifications/application/ports/notifications-repository";
import { NotificationsLayer } from "./modules/notifications/notifications.layer";
import type { OrganizationsRepository } from "./modules/organizations/application/ports/organizations-repository";
import { OrganizationsLayer } from "./modules/organizations/organizations.layer";
import type { PlacementsRepository } from "./modules/placements/application/ports/placements-repository";
import { PlacementsLayer } from "./modules/placements/placements.layer";
import type { ReportingRepository } from "./modules/reporting/application/ports/reporting-repository";
import { ReportingLayer } from "./modules/reporting/reporting.layer";
import type { StudentsRepository } from "./modules/students/application/ports/students-repository";
import { StudentsLayer } from "./modules/students/students.layer";
import type { RecruitmentReviewRepository } from "./modules/verification/application/ports/recruitment-review-repository";
import type { VerificationRepository } from "./modules/verification/application/ports/verification-repository";
import { VerificationLayer } from "./modules/verification/verification.layer";
import { DatabaseService } from "./shared/database";

export const createAppLayer = (database: Database) => {
  const databaseLayer = Layer.succeed(
    DatabaseService,
    DatabaseService.of({ db: database })
  );

  const appLayer = Layer.mergeAll(
    AuditLayer,
    IdentityLayer,
    NotificationsLayer,
    ReportingLayer,
    StudentsLayer,
    AcademicsLayer,
    OrganizationsLayer,
    InternshipsLayer,
    PlacementsLayer,
    VerificationLayer
  );

  return appLayer.pipe(Layer.provide(databaseLayer));
};

export type AppLayer = ReturnType<typeof createAppLayer>;
export type AppServices =
  | AuditRepository
  | NotificationsRepository
  | ReportingRepository
  | StudentsRepository
  | DenialAuditWriter
  | IdentityRepository
  | AcademicsRepository
  | OrganizationsRepository
  | InternshipsRepository
  | PlacementsRepository
  | RecruitmentReviewRepository
  | VerificationRepository;
