import type {
  InboxAttachmentMetaInput,
  InboxAudience,
  InboxMessageRecord,
} from "@core/modules/notifications/domain/inbox-types";
import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export interface InboxWritesRepositoryContract {
  readonly createInboxMessage: (input: {
    actorId: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }) => RepositoryEffect<{
    duplicate: boolean;
    message: InboxMessageRecord;
  }>;
  readonly createInboxThread: (input: {
    actorId: string;
    audience: InboxAudience;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    subjectType: string;
    title: string;
  }) => RepositoryEffect<{ slug: string }>;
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
  }) => RepositoryEffect<{
    created: boolean;
    message: InboxMessageRecord;
    slug: string;
  }>;
}

export class InboxWritesRepository extends Context.Service<
  InboxWritesRepository,
  InboxWritesRepositoryContract
>()("catalyst-v2/notifications/InboxWritesRepository") {}
