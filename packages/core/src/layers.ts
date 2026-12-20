import type { Database } from "@catalyst-v2/db";
import { Layer } from "effect";

import { AcademicsLayer } from "./modules/academics/academics.layer";
import type { AcademicsRepository } from "./modules/academics/application/ports/academics-repository";
import type { ApplicationsRepository } from "./modules/applications/application/ports/applications-repository";
import { ApplicationsLayer } from "./modules/applications/applications.layer";
import type { AuditRepository } from "./modules/audit/application/ports/audit-repository";
import { AuditLayer } from "./modules/audit/audit.layer";
import type { DocumentsRepository } from "./modules/documents/application/ports/documents-repository";
import { DocumentsLayer } from "./modules/documents/documents.layer";
import type { DenialAuditWriter } from "./modules/identity/application/ports/denial-audit-writer";
import type { IdentityRepository } from "./modules/identity/application/ports/identity-repository";
import type { TermsRepository } from "./modules/identity/application/ports/terms-repository";
import { IdentityLayer } from "./modules/identity/identity.layer";
import type { InternshipsRepository } from "./modules/internships/application/ports/internships-repository";
import { InternshipsLayer } from "./modules/internships/internships.layer";
import type { NoticeMailer } from "./modules/notifications/application/ports/notice-mailer";
import type { NotificationsRepository } from "./modules/notifications/application/ports/notifications-repository";
import {
  NotificationsLayer,
  notificationsLayer,
} from "./modules/notifications/notifications.layer";
import type { JournalRepository } from "./modules/ojt-records/application/ports/journal-repository";
import type { OjtRecordsRepository } from "./modules/ojt-records/application/ports/ojt-records-repository";
import type { RecordsWorkflowRepository } from "./modules/ojt-records/application/ports/records-workflow-repository";
import type { TimeRecordRepository } from "./modules/ojt-records/application/ports/time-record-repository";
import type { WarRepository } from "./modules/ojt-records/application/ports/war-repository";
import { OjtRecordsLayer } from "./modules/ojt-records/ojt-records.layer";
import type { OrganizationsRepository } from "./modules/organizations/application/ports/organizations-repository";
import { OrganizationsLayer } from "./modules/organizations/organizations.layer";
import type { AnnouncementFeedRepository } from "./modules/placements/application/ports/announcement-feed-repository";
import type { AnnouncementRepository } from "./modules/placements/application/ports/announcement-repository";
import type { OjtTemplateRepository } from "./modules/placements/application/ports/ojt-template-repository";
import type { PlacementReadsRepository } from "./modules/placements/application/ports/placement-reads-repository";
import type { PlacementWorkflowRepository } from "./modules/placements/application/ports/placement-workflow-repository";
import type { PlacementsRepository } from "./modules/placements/application/ports/placements-repository";
import type { RecordsPlacementRepository } from "./modules/placements/application/ports/records-placement-repository";
import { PlacementsLayer } from "./modules/placements/placements.layer";
import type { ReportingRepository } from "./modules/reporting/application/ports/reporting-repository";
import { ReportingLayer } from "./modules/reporting/reporting.layer";
import type { RequestsRepository } from "./modules/requests/application/ports/requests-repository";
import { RequestsLayer } from "./modules/requests/requests.layer";
import type { StudentRequirementsRepository } from "./modules/requirements/application/ports/requirements-repository";
import { RequirementsLayer } from "./modules/requirements/requirements.layer";
import type { StudentsRepository } from "./modules/students/application/ports/students-repository";
import { StudentsLayer } from "./modules/students/students.layer";
import type { RecruitmentReviewRepository } from "./modules/verification/application/ports/recruitment-review-repository";
import type { VerificationRepository } from "./modules/verification/application/ports/verification-repository";
import { VerificationLayer } from "./modules/verification/verification.layer";
import { DatabaseService } from "./shared/database";

export interface AppLayerOptions {
  readonly noticeMailer?: Layer.Layer<NoticeMailer>;
}

export const createAppLayer = (
  database: Database,
  options: AppLayerOptions = {}
) => {
  const databaseLayer = Layer.succeed(
    DatabaseService,
    DatabaseService.of({ db: database })
  );

  const appLayer = Layer.mergeAll(
    options.noticeMailer
      ? notificationsLayer(options.noticeMailer)
      : NotificationsLayer,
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

  return appLayer.pipe(Layer.provide(databaseLayer));
};

export type AppLayer = ReturnType<typeof createAppLayer>;

export type AppServices =
  | ApplicationsRepository
  | AuditRepository
  | DocumentsRepository
  | NotificationsRepository
  | NoticeMailer
  | ReportingRepository
  | StudentsRepository
  | DenialAuditWriter
  | IdentityRepository
  | TermsRepository
  | AcademicsRepository
  | OrganizationsRepository
  | InternshipsRepository
  | PlacementsRepository
  | PlacementReadsRepository
  | PlacementWorkflowRepository
  | OjtTemplateRepository
  | AnnouncementRepository
  | AnnouncementFeedRepository
  | RecordsPlacementRepository
  | OjtRecordsRepository
  | StudentRequirementsRepository
  | JournalRepository
  | TimeRecordRepository
  | WarRepository
  | RecordsWorkflowRepository
  | RequestsRepository
  | RecruitmentReviewRepository
  | VerificationRepository;
