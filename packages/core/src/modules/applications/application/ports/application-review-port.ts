import type {
  ApplicationDetail,
  ApplicationRow,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type {
  ApplicationsQuery,
  ApplicationAuditEvent,
  ReviewedApplication,
} from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface ApplicationReviewPortContract {
  readonly addInterview: (input: {
    actor: Actor;
    interview: {
      applicationId: string;
      mode: InterviewMode;
      notes: string | null;
      scheduledAt: Date;
    };
  }) => ApplicationsRepositoryEffect<{
    application: ApplicationDetail;
    auditEvents: readonly ApplicationAuditEvent[];
  }>;
  readonly getApplication: (input: {
    actor: Actor;
    applicationId: string;
  }) => ApplicationsRepositoryEffect<ApplicationDetail | null>;
  readonly listApplications: (
    query: ApplicationsQuery
  ) => ApplicationsRepositoryEffect<ApplicationRow[]>;
  readonly reviewApplication: (input: {
    actor: Actor;
    applicationId: string;
    note: string | null;
    status: ApplicationStatus;
  }) => ApplicationsRepositoryEffect<ReviewedApplication>;
}

export class ApplicationReviewPort extends Context.Service<
  ApplicationReviewPort,
  ApplicationReviewPortContract
>()("catalyst-v2/applications/ApplicationReviewPort") {}
