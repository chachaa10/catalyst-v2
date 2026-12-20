import type {
  ApplicationRow,
  StudentApplyContext,
} from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface ApplicationSubmissionPortContract {
  readonly apply: (input: {
    actorId: string;
    consent: boolean;
    coverNote?: string | null;
    endorsementDocumentId: string;
    postingId: string;
    resumeDocumentId: string;
    sharingAcknowledged?: boolean;
  }) => ApplicationsRepositoryEffect<ApplicationRow>;
  readonly getStudentApplyContext: (input: {
    actor: Actor;
    postingId: string;
  }) => ApplicationsRepositoryEffect<StudentApplyContext>;
  readonly withdrawApplication: (input: {
    actor: Actor;
    applicationId: string;
    reason: string | null;
  }) => ApplicationsRepositoryEffect<ApplicationRow>;
}

export class ApplicationSubmissionPort extends Context.Service<
  ApplicationSubmissionPort,
  ApplicationSubmissionPortContract
>()("catalyst-v2/applications/ApplicationSubmissionPort") {}
