import { Context } from "effect";

import type { ApplicationAuditEvent } from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface PostingTakedownRecipient {
  readonly email: string;
  readonly userId: string;
}

export interface PostingTakedownCancelledInterview {
  readonly applicationId: string;
  readonly applicationSlug: string;
  readonly companyName: string;
  readonly role: string;
  readonly scheduledAt: string;
  readonly student: PostingTakedownRecipient;
  readonly representativeRecipients: readonly PostingTakedownRecipient[];
}

export interface PostingTakedownApplicationOutcome {
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly cancelledInterviews: readonly PostingTakedownCancelledInterview[];
  readonly companyName: string;
  readonly postingSlug: string;
  readonly remindersCancelled: number;
  readonly representativeRecipients: readonly PostingTakedownRecipient[];
  readonly role: string;
  readonly studentRecipients: readonly PostingTakedownRecipient[];
}

export interface PostingTakedownPortContract {
  readonly applyPostingTakedown: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
    postingId: string;
  }) => ApplicationsRepositoryEffect<PostingTakedownApplicationOutcome>;
}

export class PostingTakedownPort extends Context.Service<
  PostingTakedownPort,
  PostingTakedownPortContract
>()("catalyst-v2/applications/PostingTakedownPort") {}
