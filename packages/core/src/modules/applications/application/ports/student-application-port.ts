import type {
  StudentApplicationDetail,
  StudentApplicationListPage,
  StudentApplicationListItem,
  StudentApplicationTab,
} from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type {
  ApplicationAuditEvent,
  InterviewNoticeFacts,
  StudentInterviewMutationOutcome,
} from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface StudentApplicationPortContract {
  readonly confirmInterview: (input: {
    actor: Actor;
    applicationId: string;
    interviewId?: string | null | undefined;
    now?: Date | undefined;
  }) => ApplicationsRepositoryEffect<{
    application: StudentApplicationDetail;
    auditEvents: readonly ApplicationAuditEvent[];
    notice?: InterviewNoticeFacts | null;
  }>;
  readonly getStudentApplicationDetail: (input: {
    actor: Actor;
    applicationId: string;
  }) => ApplicationsRepositoryEffect<StudentApplicationDetail>;
  readonly getStudentPublicKey: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<string>;
  readonly listStudentApplications: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<StudentApplicationListItem[]>;
  readonly listStudentApplicationsPage: (input: {
    actor: Actor;
    page: number;
    size: number;
    tab: StudentApplicationTab;
  }) => ApplicationsRepositoryEffect<StudentApplicationListPage>;
  readonly requestInterviewReschedule: (input: {
    actor: Actor;
    applicationId: string;
    interviewId?: string | null | undefined;
    now?: Date | undefined;
    proposedDurationMinutes?: number | null | undefined;
    proposedStartsAt?: Date | null | undefined;
    reason: string;
  }) => ApplicationsRepositoryEffect<StudentInterviewMutationOutcome>;
  readonly respondInterviewAlternative: (input: {
    actor: Actor;
    decisionReason?: string | null | undefined;
    now?: Date | undefined;
    requestId: string;
    response: "accept" | "decline";
  }) => ApplicationsRepositoryEffect<StudentInterviewMutationOutcome>;
}

export class StudentApplicationPort extends Context.Service<
  StudentApplicationPort,
  StudentApplicationPortContract
>()("catalyst-v2/applications/StudentApplicationPort") {}
