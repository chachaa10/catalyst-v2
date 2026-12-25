import type { Database } from "@catalyst-v2/db";
import { Layer } from "effect";

import { AcademicsLayer } from "./modules/academics/academics.layer";
import { ApplicationsLayer } from "./modules/applications/applications.layer";
import { AuditLayer } from "./modules/audit/audit.layer";
import type { FileStorage } from "./modules/documents/application/ports/file-storage";
import { documentsLayer } from "./modules/documents/documents.layer";
import { IdentityLayer } from "./modules/identity/identity.layer";
import { InternshipsLayer } from "./modules/internships/internships.layer";
import type { NoticeMailer } from "./modules/notifications/application/ports/notice-mailer";
import { notificationsLayer } from "./modules/notifications/notifications.layer";
import { OjtRecordsLayer } from "./modules/ojt-records/ojt-records.layer";
import { OrganizationsLayer } from "./modules/organizations/organizations.layer";
import { PlacementsLayer } from "./modules/placements/placements.layer";
import { ReportingLayer } from "./modules/reporting/reporting.layer";
import { RequestsLayer } from "./modules/requests/requests.layer";
import { RequirementsLayer } from "./modules/requirements/requirements.layer";
import { StudentsLayer } from "./modules/students/students.layer";
import { VerificationLayer } from "./modules/verification/verification.layer";
import { AdviserDeactivationGuardLive } from "./shared/adviser-deactivation-guard";
import { AuditorDeactivationContinuityLive } from "./shared/auditor-deactivation-continuity";
import { DatabaseService } from "./shared/database";
import { RepresentativeDeactivationContinuityLive } from "./shared/representative-deactivation-continuity";
import type { ResiliencePolicy } from "./shared/resilience";
import { TransactionService } from "./shared/transaction";

export type { ResiliencePolicy } from "./shared/resilience";

export interface AppLayerOptions {
  readonly fileStorage?: Layer.Layer<FileStorage>;
  readonly fileStoragePolicy?: ResiliencePolicy;
  readonly noticeMailer?: Layer.Layer<NoticeMailer>;
  readonly noticeMailerPolicy?: ResiliencePolicy;
}

export const createAppLayer = (
  database: Database,
  options: AppLayerOptions = {}
) => {
  const databaseLayer = Layer.mergeAll(
    Layer.succeed(DatabaseService, DatabaseService.of({ db: database })),
    Layer.succeed(
      TransactionService,
      TransactionService.of({ active: false, db: database })
    )
  );

  const notifications = notificationsLayer(
    options.noticeMailer,
    options.noticeMailerPolicy
  );

  const documents = documentsLayer(
    options.fileStorage,
    options.fileStoragePolicy
  );

  const appLayer = Layer.mergeAll(
    AdviserDeactivationGuardLive,
    AuditorDeactivationContinuityLive,
    RepresentativeDeactivationContinuityLive,
    notifications,
    ApplicationsLayer,
    AuditLayer,
    documents,
    IdentityLayer,
    ReportingLayer,
    StudentsLayer,
    AcademicsLayer,
    OrganizationsLayer,
    InternshipsLayer,
    PlacementsLayer,
    RequirementsLayer,
    OjtRecordsLayer,
    RequestsLayer,
    VerificationLayer
  );

  return appLayer.pipe(Layer.provideMerge(databaseLayer));
};

export type AppLayer = ReturnType<typeof createAppLayer>;

export type AppServices = Layer.Success<AppLayer>;
