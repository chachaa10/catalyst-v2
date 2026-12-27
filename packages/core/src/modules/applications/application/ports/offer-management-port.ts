import type { ApplicationOfferContext } from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type {
  ApplicationAuditEvent,
  CancelledInterviewNoticeFacts,
  ExpiredOfferRecord,
  OfferExtensionMutationOutcome,
  OfferGateFacts,
  OfferMutationOutcome,
  OfferReminderJobRecord,
  OfferReminderNoticeRecord,
  OfferResponseOutcome,
} from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface OfferManagementPortContract {
  readonly decideOfferExtension: (input: {
    actor: Actor;
    approvedDeadline?: Date | null;
    decision: "approve" | "deny";
    now: Date;
    reason?: string | null;
    requestId: string;
  }) => ApplicationsRepositoryEffect<OfferExtensionMutationOutcome>;
  readonly expireOffers: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
  }) => ApplicationsRepositoryEffect<ExpiredOfferRecord[]>;
  readonly getApplicationOfferContext: (input: {
    actor: Actor;
    applicationId: string;
    now: Date;
  }) => ApplicationsRepositoryEffect<ApplicationOfferContext>;
  readonly getOfferCompanyPdf: (input: {
    actor: Actor;
    offerId: string;
  }) => ApplicationsRepositoryEffect<{
    fileName: string;
    mimeType: string;
    storageKey: string;
  }>;
  readonly getOfferGateFacts: (input: {
    offerId: string;
  }) => ApplicationsRepositoryEffect<OfferGateFacts | null>;
  readonly listDueOfferReminderJobs: (input: {
    now: Date;
  }) => ApplicationsRepositoryEffect<OfferReminderJobRecord[]>;
  readonly processOfferReminderJob: (input: {
    jobId: string;
    now: Date;
  }) => ApplicationsRepositoryEffect<OfferReminderNoticeRecord | null>;
  readonly reissueOffer: (input: {
    actor: Actor;
    branchId?: string | null;
    companyPdfDocumentId?: string | null;
    now: Date;
    offerId: string;
    reason?: string | null;
    responseDeadline?: Date | null;
    senderNote?: string | null;
  }) => ApplicationsRepositoryEffect<OfferMutationOutcome>;
  readonly requestOfferExtension: (input: {
    actor: Actor;
    now: Date;
    offerId: string;
    reason?: string | null;
    requestedUntil: Date;
  }) => ApplicationsRepositoryEffect<OfferExtensionMutationOutcome>;
  readonly placementRecipients: (
    slugs: readonly string[]
  ) => ApplicationsRepositoryEffect<
    readonly {
      applicationId: string;
      student: string;
      role: string;
      recipient: { userId: string; email: string };
    }[]
  >;
  readonly closeRecruitment: (input: {
    studentId: bigint;
    now: Date;
  }) => ApplicationsRepositoryEffect<{
    auditEvents: ApplicationAuditEvent[];
    interviewNotices: readonly CancelledInterviewNoticeFacts[];
    closedApplicationSlugs: string[];
    withdrawnOfferSlugs: string[];
  }>;
  readonly respondOffer: (input: {
    acknowledged?: boolean;
    actor: Actor;
    alternateBranchAcknowledged?: boolean;
    now: Date;
    offerId: string;
    reason?: string | null;
    response: "accept" | "decline";
  }) => ApplicationsRepositoryEffect<OfferResponseOutcome>;
  readonly sendOffer: (input: {
    actor: Actor;
    applicationId: string;
    branchId?: string | null;
    companyPdfDocumentId?: string | null;
    now: Date;
    responseDeadline: Date;
    senderNote?: string | null;
  }) => ApplicationsRepositoryEffect<OfferMutationOutcome>;
  readonly withdrawOffer: (input: {
    actor: Actor;
    now: Date;
    offerId: string;
    reason: string;
  }) => ApplicationsRepositoryEffect<OfferMutationOutcome>;
}

export class OfferManagementPort extends Context.Service<
  OfferManagementPort,
  OfferManagementPortContract
>()("catalyst-v2/applications/OfferManagementPort") {}
