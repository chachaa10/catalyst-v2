import type {
  StudentApplicationDraft,
  StudentApplicationDraftPage,
  StudentApplicationPreview,
  StudentApplyContext,
} from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type {
  AppliedApplication,
  WithdrawnApplication,
} from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface ApplicationDraftInput {
  actor: Actor;
  branchId?: string | null | undefined;
  coverNote?: string | null | undefined;
  endorsementDocumentId?: string | null | undefined;
  postingId: string;
  requirementFiles?: Readonly<Record<string, string>> | undefined;
  resumeDocumentId?: string | null | undefined;
  step?: 1 | 2 | 3 | undefined;
}

export interface ApplicationPreviewInput {
  actor: Actor;
  branchId?: string | null | undefined;
  coverNote?: string | null | undefined;
  endorsementDocumentId?: string | null | undefined;
  postingId: string;
  requirementFiles?: Readonly<Record<string, string>> | undefined;
  resumeDocumentId?: string | null | undefined;
}

export interface ApplicationSubmissionPortContract {
  readonly apply: (input: {
    actorId: string;
    branchId?: string | undefined;
    consent: boolean;
    coverNote?: string | null;
    endorsementDocumentId?: string | null | undefined;
    now: Date;
    postingId: string;
    requirementFiles?: Readonly<Record<string, string>> | undefined;
    resumeDocumentId: string;
    sharingAcknowledged?: boolean;
  }) => ApplicationsRepositoryEffect<AppliedApplication>;
  readonly discardDraft: (input: {
    actor: Actor;
    postingId: string;
  }) => ApplicationsRepositoryEffect<void>;
  readonly getStudentApplyContext: (input: {
    actor: Actor;
    postingId: string;
  }) => ApplicationsRepositoryEffect<StudentApplyContext>;
  readonly countStudentApplicationDrafts: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<number>;
  readonly listStudentApplicationDrafts: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<StudentApplicationDraft[]>;
  readonly listStudentApplicationDraftsPage: (input: {
    actor: Actor;
    page: number;
    size: number;
  }) => ApplicationsRepositoryEffect<StudentApplicationDraftPage>;
  readonly previewStudentApplication: (
    input: ApplicationPreviewInput
  ) => ApplicationsRepositoryEffect<StudentApplicationPreview>;
  readonly saveDraft: (
    input: ApplicationDraftInput
  ) => ApplicationsRepositoryEffect<StudentApplicationDraft>;
  readonly withdrawApplication: (input: {
    actor: Actor;
    applicationId: string;
    now?: Date | undefined;
    reason: string | null;
  }) => ApplicationsRepositoryEffect<WithdrawnApplication>;
}

export class ApplicationSubmissionPort extends Context.Service<
  ApplicationSubmissionPort,
  ApplicationSubmissionPortContract
>()("catalyst-v2/applications/ApplicationSubmissionPort") {}
