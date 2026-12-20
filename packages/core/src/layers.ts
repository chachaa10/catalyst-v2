import type { Database } from "@catalyst-v2/db";
import { Layer } from "effect";

import { AcademicsLayer } from "./modules/academics/academics.layer";
import { ApplicationsLayer } from "./modules/applications/applications.layer";
import { AuditLayer } from "./modules/audit/audit.layer";
import { DocumentsLayer } from "./modules/documents/documents.layer";
import { IdentityLayer } from "./modules/identity/identity.layer";
import { InternshipsLayer } from "./modules/internships/internships.layer";
import type { NoticeMailer } from "./modules/notifications/application/ports/notice-mailer";
import {
  NotificationsLayer,
  notificationsLayer,
} from "./modules/notifications/notifications.layer";
import { OjtRecordsLayer } from "./modules/ojt-records/ojt-records.layer";
import { OrganizationsLayer } from "./modules/organizations/organizations.layer";
import { PlacementsLayer } from "./modules/placements/placements.layer";
import { ReportingLayer } from "./modules/reporting/reporting.layer";
import { RequestsLayer } from "./modules/requests/requests.layer";
import { RequirementsLayer } from "./modules/requirements/requirements.layer";
import { StudentsLayer } from "./modules/students/students.layer";
import { VerificationLayer } from "./modules/verification/verification.layer";
import { DatabaseService } from "./shared/database";
import { TransactionService } from "./shared/transaction";

export interface AppLayerOptions {
  readonly noticeMailer?: Layer.Layer<NoticeMailer>;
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

  const notifications = options.noticeMailer
    ? notificationsLayer(options.noticeMailer)
    : NotificationsLayer;

  const appLayer = Layer.mergeAll(
    notifications,
    ApplicationsLayer,
    AuditLayer,
    DocumentsLayer,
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
