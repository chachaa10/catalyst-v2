import type {
  ApplicationDetail,
  ApplicationRow,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationStatus,
  InterviewAttendanceOutcome,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type {
  ApplicationsQuery,
  BulkReviewInput,
  BulkReviewOutcome,
  EmployerApplicationDocumentDownload,
  InterviewRoundMutationOutcome,
  ReviewedApplication,
} from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface ApplicationReviewPortContract {
  readonly addInterview: (input: {
    actor: Actor;
    interview: {
      applicationId: string;
      durationMinutes?: number | null | undefined;
      instructions?: string | null | undefined;
      location?: string | null | undefined;
      mode: InterviewMode;
      notes: string | null;
      phoneContact?: string | null | undefined;
      scheduledAt: Date;
      title?: string | null | undefined;
      videoLink?: string | null | undefined;
    };
    now?: Date | undefined;
  }) => ApplicationsRepositoryEffect<InterviewRoundMutationOutcome>;
  readonly cancelInterview: (input: {
    actor: Actor;
    interviewId: string;
    now?: Date | undefined;
    reason: string;
  }) => ApplicationsRepositoryEffect<InterviewRoundMutationOutcome>;
  readonly changeInterview: (input: {
    actor: Actor;
    durationMinutes?: number | null | undefined;
    instructions?: string | null | undefined;
    interviewId: string;
    location?: string | null | undefined;
    mode?: InterviewMode | undefined;
    now?: Date | undefined;
    phoneContact?: string | null | undefined;
    reason: string;
    scheduledAt?: Date | undefined;
    title?: string | null | undefined;
    videoLink?: string | null | undefined;
  }) => ApplicationsRepositoryEffect<InterviewRoundMutationOutcome>;
  readonly decideInterviewReschedule: (input: {
    actor: Actor;
    decision: "alternative" | "approve" | "decline";
    decisionReason?: string | null | undefined;
    durationMinutes?: number | null | undefined;
    now?: Date | undefined;
    requestId: string;
    scheduledAt?: Date | null | undefined;
  }) => ApplicationsRepositoryEffect<InterviewRoundMutationOutcome>;
  readonly recordInterviewAttendance: (input: {
    actor: Actor;
    interviewId: string;
    note?: string | null | undefined;
    now?: Date | undefined;
    outcome: InterviewAttendanceOutcome;
  }) => ApplicationsRepositoryEffect<InterviewRoundMutationOutcome>;
  readonly bulkReviewApplications: (
    input: BulkReviewInput
  ) => ApplicationsRepositoryEffect<BulkReviewOutcome>;
  readonly compareApplications: (input: {
    actor: Actor;
    applicationIds: readonly string[];
    postingId: string;
  }) => ApplicationsRepositoryEffect<ApplicationDetail[]>;
  readonly getApplication: (input: {
    actor: Actor;
    applicationId: string;
  }) => ApplicationsRepositoryEffect<ApplicationDetail | null>;
  readonly getApplicationDocument: (input: {
    actor: Actor;
    applicationId: string;
    documentId: string;
  }) => ApplicationsRepositoryEffect<EmployerApplicationDocumentDownload>;
  readonly listApplications: (
    query: ApplicationsQuery
  ) => ApplicationsRepositoryEffect<ApplicationRow[]>;
  readonly reviewApplication: (input: {
    actor: Actor;
    applicationId: string;
    note: string | null;
    now?: Date | undefined;
    status: ApplicationStatus;
  }) => ApplicationsRepositoryEffect<ReviewedApplication>;
}

export class ApplicationReviewPort extends Context.Service<
  ApplicationReviewPort,
  ApplicationReviewPortContract
>()("catalyst-v2/applications/ApplicationReviewPort") {}
