import type {
  InboxContextCandidate,
  InboxMessageRecord,
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
} from "@core/modules/notifications/domain/inbox-types";
import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export interface InboxSubjectLookupRequest {
  readonly actorId: string;
  readonly now?: Date;
  readonly purpose?: "inbox" | "inquiry";
  readonly subjectId: string | null;
  readonly subjectSlug: string | null;
  readonly subjectType: string;
}

export interface InboxReadsRepositoryContract {
  readonly findInboxAttachment: (input: {
    fileId: string;
    threadId: string;
  }) => RepositoryEffect<{
    fileName: string;
    storageKey: string;
  } | null>;
  readonly findInboxThread: (input: {
    threadSlug: string;
    userId: string;
  }) => RepositoryEffect<InboxThreadCandidateRecord | null>;
  readonly findInboxThreadBySlug: (input: {
    threadSlug: string;
  }) => RepositoryEffect<InboxThreadCandidateRecord | null>;
  readonly findInboxThreadBySubject: (input: {
    audienceId: string;
    subjectId: string;
    subjectType: string;
    userId: string;
  }) => RepositoryEffect<{ slug: string; status: string } | null>;
  readonly findInboxThreadForSubject: (input: {
    subjectId: string;
    subjectType: string;
  }) => RepositoryEffect<{ slug: string; status: string } | null>;
  readonly findInboxThreadsForSubjects: (input: {
    actorId: string;
    subjects: readonly {
      audienceId: string;
      subjectId: string;
      subjectType: string;
    }[];
  }) => RepositoryEffect<({ slug: string; status: string } | null)[]>;
  readonly listInboxCandidates: (input: {
    userId: string;
  }) => RepositoryEffect<InboxThreadCandidateRecord[]>;
  readonly listInboxContextCandidates: (input: {
    actorId: string;
  }) => RepositoryEffect<InboxContextCandidate[]>;
  readonly listInboxMessages: (input: {
    threadId: string;
  }) => RepositoryEffect<InboxMessageRecord[]>;
  readonly resolveInboxSubject: (input: {
    actorId: string;
    now?: Date;
    purpose?: "inbox" | "inquiry";
    subjectId: string | null;
    subjectSlug: string | null;
    subjectType: string;
  }) => RepositoryEffect<InboxSubjectResolution>;
  readonly resolveInboxSubjects: (input: {
    requests: readonly InboxSubjectLookupRequest[];
  }) => RepositoryEffect<InboxSubjectResolution[]>;
}

export class InboxReadsRepository extends Context.Service<
  InboxReadsRepository,
  InboxReadsRepositoryContract
>()("catalyst-v2/notifications/InboxReadsRepository") {}
