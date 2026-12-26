import type { StudentApplyContext } from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type {
  AppliedApplication,
  WithdrawnApplication,
} from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface ApplicationSubmissionPortContract {
  readonly apply: (input: {
    actorId: string;
    branchId?: string | undefined;
    consent: boolean;
    coverNote?: string | null;
    endorsementDocumentId: string;
    now: Date;
    postingId: string;
    resumeDocumentId: string;
    sharingAcknowledged?: boolean;
  }) => ApplicationsRepositoryEffect<AppliedApplication>;
  readonly getStudentApplyContext: (input: {
    actor: Actor;
    postingId: string;
  }) => ApplicationsRepositoryEffect<StudentApplyContext>;
  readonly withdrawApplication: (input: {
    actor: Actor;
    applicationId: string;
    reason: string | null;
  }) => ApplicationsRepositoryEffect<WithdrawnApplication>;
}

export class ApplicationSubmissionPort extends Context.Service<
  ApplicationSubmissionPort,
  ApplicationSubmissionPortContract
>()("catalyst-v2/applications/ApplicationSubmissionPort") {}
