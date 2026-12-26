import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  InboxAttachmentMetaInput,
  InboxAudience,
  InboxMessageRecord,
  InboxParticipantSeed,
} from "@core/modules/notifications/domain/inbox-types";
import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export interface InboxMessageWriteOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly duplicate: boolean;
  readonly message: InboxMessageRecord;
}

export interface InboxThreadWriteOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly slug: string;
}

export interface AnnouncementInquiryWriteOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly created: boolean;
  readonly message: InboxMessageRecord;
  readonly slug: string;
}

export interface InboxWritesRepositoryContract {
  readonly createInboxMessage: (input: {
    actorId: string;
    actorRole: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }) => RepositoryEffect<InboxMessageWriteOutcome>;
  readonly createInboxThread: (input: {
    actorId: string;
    actorRole: string;
    audience: InboxAudience;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    subjectType: string;
    title: string;
  }) => RepositoryEffect<InboxThreadWriteOutcome>;
  readonly ensureApplicationConversationThread: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
    participants: readonly InboxParticipantSeed[];
    subjectId: string;
    subjectSlug: string;
    title: string;
  }) => RepositoryEffect<
    InboxThreadWriteOutcome & { readonly created: boolean }
  >;
  readonly markInboxThreadRead: (input: {
    now: Date;
    threadId: string;
    userId: string;
  }) => RepositoryEffect<void>;
  readonly saveAnnouncementInquiry: (input: {
    actorId: string;
    audience: InboxAudience;
    body: string;
    messageSlug: string;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    title: string;
  }) => RepositoryEffect<AnnouncementInquiryWriteOutcome>;
}

export class InboxWritesRepository extends Context.Service<
  InboxWritesRepository,
  InboxWritesRepositoryContract
>()("catalyst-v2/notifications/InboxWritesRepository") {}
