import { randomUUID } from "node:crypto";

import { maxFileBytes } from "@core/modules/documents/documents.public";
import { authorize } from "@core/modules/identity/identity.public";
import {
  inboxAttachmentLimit,
  inboxAttachmentMimeTypes,
  inboxAttachmentStorageKeyPattern,
  inboxBodyMaxLength,
  inboxCategoryForSubject,
  inboxChecksumPattern,
  inboxNoncePattern,
  isInboxAttachmentMimeType,
  isInboxCategory,
  isInboxView,
  previewMessageBody,
  threadClosedReason,
  threadClosedState,
} from "@core/modules/notifications/domain/inbox-types";
import type {
  AnnouncementInquiryContextResult,
  AnnouncementInquiryStartResult,
  InboxAttachmentMetaInput,
  InboxCategory,
  InboxContextView,
  InboxListView,
  InboxMessageView,
  InboxStartResult,
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
  InboxThreadListItem,
  InboxThreadView,
  InboxView,
} from "@core/modules/notifications/domain/inbox-types";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import {
  notificationConflictError,
  notificationErrorFromIdentity,
  notificationForbiddenError,
  notificationNotFoundError,
  notificationValidationError,
} from "./notification-errors";
import { recordNotificationAudits } from "./notification-event-recording";
import { InboxReadsRepository } from "./ports/inbox-reads-repository";
import { InboxWritesRepository } from "./ports/inbox-writes-repository";
import { inNotificationTransaction } from "./transaction";

const accountGuard = (actor: Actor, action: "read" | "update") =>
  authorize({
    action,
    actor,
    resource: "account",
    targetId: actor.userId,
    targetType: "user",
  }).pipe(Effect.mapError(notificationErrorFromIdentity));

const studentGuard = (actor: Actor, action: "read" | "update") =>
  accountGuard(actor, action).pipe(
    Effect.flatMap(() =>
      actor.role === "student"
        ? Effect.void
        : Effect.fail(notificationForbiddenError("student_account_only"))
    )
  );

type AuthorizedInboxSubject = Extract<
  InboxSubjectResolution,
  { readonly authorized: true }
>;

const trimmedOrFallback = (
  value: string | null | undefined,
  fallback: string
) => {
  const trimmed = value?.trim() ?? "";

  return trimmed.length > 0 ? trimmed : fallback;
};

const matchesInboxListFilters = (input: {
  candidate: InboxThreadCandidateRecord;
  category: InboxCategory | null;
  subject: AuthorizedInboxSubject;
  view: InboxView;
}) => {
  const { candidate, category, subject, view } = input;

  if (view === "unread" && candidate.unreadCount === 0) {
    return false;
  }

  if (view === "closed" && candidate.status === "open") {
    return false;
  }

  if (category !== null && subject.category !== category) {
    return false;
  }

  return true;
};

const matchesInboxSearch = (input: {
  candidate: InboxThreadCandidateRecord;
  lastMessagePreview: string;
  needle: string;
  participantNames: readonly string[];
  subject: AuthorizedInboxSubject;
  title: string;
}) => {
  if (input.needle.length === 0) {
    return true;
  }

  const haystack = [
    input.title,
    input.subject.contextLabel,
    input.candidate.subjectSlug ?? "",
    ...input.participantNames,
    input.candidate.lastMessage?.senderName ?? "",
    input.lastMessagePreview,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(input.needle);
};

export const readInboxList = Effect.fn("notifications.readInboxList")(
  function* readInboxList(input: {
    actor: Actor;
    category: string | null;
    search: string | null;
    view: string | null;
  }) {
    yield* studentGuard(input.actor, "read");
    const repository = yield* InboxReadsRepository;

    const candidates = yield* repository.listInboxCandidates({
      userId: input.actor.userId,
    });

    const resolved = yield* Effect.forEach(
      candidates,
      (candidate) =>
        Effect.gen(function* resolveCandidate() {
          const subject = yield* repository.resolveInboxSubject({
            actorId: input.actor.userId,
            subjectId: candidate.subjectId,
            subjectSlug: candidate.subjectSlug,
            subjectType: candidate.subjectType,
          });

          return subject.authorized ? { candidate, subject } : null;
        }),
      { concurrency: 4 }
    );

    const view = isInboxView(input.view) ? input.view : "all";
    const category = isInboxCategory(input.category) ? input.category : null;
    const search = input.search?.trim() ?? "";
    const needle = search.toLowerCase();
    const items: InboxThreadListItem[] = [];

    for (const entry of resolved) {
      if (entry === null) {
        continue;
      }

      const { candidate, subject } = entry;

      if (
        !matchesInboxListFilters({
          candidate,
          category,
          subject,
          view,
        })
      ) {
        continue;
      }

      const title = trimmedOrFallback(candidate.title, subject.threadTitle);

      const lastMessagePreview = previewMessageBody(
        candidate.lastMessage?.body ?? "",
        120
      );

      const lastMessageAt =
        candidate.lastMessage?.createdAt ?? candidate.updatedAt;

      const participantNames = candidate.participants
        .filter((participant) => participant.userId !== input.actor.userId)
        .map((participant) => participant.name);

      if (
        !matchesInboxSearch({
          candidate,
          lastMessagePreview,
          needle,
          participantNames,
          subject,
          title,
        })
      ) {
        continue;
      }

      items.push({
        category: subject.category,
        contextLabel: subject.contextLabel,
        id: candidate.id,
        lastMessageAt,
        lastMessagePreview,
        participantNames,
        recordHref: subject.recordHref,
        slug: candidate.slug,
        status: candidate.status,
        title,
        unreadCount: candidate.unreadCount,
      });
    }

    items.sort((left, right) =>
      right.lastMessageAt.localeCompare(left.lastMessageAt)
    );

    return {
      category,
      items,
      search,
      view,
    } satisfies InboxListView;
  }
);

export const readInboxThread = Effect.fn("notifications.readInboxThread")(
  function* readInboxThread(input: {
    actor: Actor;
    now: Date;
    threadSlug: string;
  }) {
    yield* studentGuard(input.actor, "read");
    const repository = yield* InboxReadsRepository;
    const writes = yield* InboxWritesRepository;

    const candidate = yield* repository.findInboxThread({
      threadSlug: input.threadSlug,
      userId: input.actor.userId,
    });

    if (candidate === null) {
      return yield* notificationNotFoundError("conversation");
    }

    const subject = yield* repository.resolveInboxSubject({
      actorId: input.actor.userId,
      subjectId: candidate.subjectId,
      subjectSlug: candidate.subjectSlug,
      subjectType: candidate.subjectType,
    });

    if (!subject.authorized) {
      return yield* notificationNotFoundError("conversation");
    }

    const messages = yield* repository.listInboxMessages({
      threadId: candidate.id,
    });

    let readWatermarkIso = "1970-01-01T00:00:00.000Z";

    for (const message of messages) {
      if (message.createdAt > readWatermarkIso) {
        readWatermarkIso = message.createdAt;
      }
    }

    yield* writes.markInboxThreadRead({
      now: DateTime.toDateUtc(DateTime.makeUnsafe(readWatermarkIso)),
      threadId: candidate.id,
      userId: input.actor.userId,
    });

    const closedReason = threadClosedReason(candidate.status);

    const messageViews: InboxMessageView[] = messages.map((message) => ({
      ...message,
      isOwn: message.senderId === input.actor.userId,
    }));

    return {
      canReply: candidate.status === "open",
      closedReason,
      contextLabel: subject.contextLabel,
      id: candidate.id,
      messages: messageViews,
      participants: candidate.participants.map((participant) => ({
        name: participant.name,
        participantRole: participant.participantRole,
        role: participant.role,
        userId: participant.userId,
      })),
      recordHref: subject.recordHref,
      slug: candidate.slug,
      status: candidate.status,
      subjectSlug: candidate.subjectSlug,
      subjectType: candidate.subjectType,
      title: trimmedOrFallback(candidate.title, subject.threadTitle),
    } satisfies InboxThreadView;
  }
);

const attachmentValidationError = (attachment: InboxAttachmentMetaInput) => {
  const mimeType = attachment.mimeType.trim().toLowerCase();

  if (
    !isInboxAttachmentMimeType(mimeType) ||
    !inboxAttachmentMimeTypes.some((type) => type === mimeType)
  ) {
    return notificationValidationError("attachment_mime_invalid");
  }

  if (
    attachment.fileName.trim().length === 0 ||
    attachment.fileName.length > 255
  ) {
    return notificationValidationError("attachment_name_missing");
  }

  if (!inboxAttachmentStorageKeyPattern.test(attachment.storageKey)) {
    return notificationValidationError("attachment_storage_key_invalid");
  }

  if (!inboxChecksumPattern.test(attachment.checksumSha256)) {
    return notificationValidationError("attachment_checksum_invalid");
  }

  if (!Number.isInteger(attachment.sizeBytes) || attachment.sizeBytes <= 0) {
    return notificationValidationError("attachment_empty");
  }

  if (attachment.sizeBytes > maxFileBytes) {
    return notificationValidationError("attachment_too_large");
  }

  return null;
};

const validateAttachments = (
  attachments: readonly InboxAttachmentMetaInput[]
) => {
  if (attachments.length > inboxAttachmentLimit) {
    return Effect.fail(notificationValidationError("attachment_limit"));
  }

  for (const attachment of attachments) {
    const error = attachmentValidationError(attachment);

    if (error !== null) {
      return Effect.fail(error);
    }
  }

  return Effect.void;
};

export const sendInboxMessage = Effect.fn("notifications.sendInboxMessage")(
  function* sendInboxMessage(input: {
    actor: Actor;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    nonce: string | null;
    now: Date;
    threadSlug: string;
  }) {
    yield* studentGuard(input.actor, "update");

    if (input.body.length > inboxBodyMaxLength) {
      return yield* notificationValidationError("message_too_long");
    }

    if (input.body.trim().length === 0) {
      return yield* notificationValidationError("message_required");
    }

    yield* validateAttachments(input.attachments);
    const repository = yield* InboxReadsRepository;
    const writes = yield* InboxWritesRepository;

    const candidate = yield* repository.findInboxThread({
      threadSlug: input.threadSlug,
      userId: input.actor.userId,
    });

    if (candidate === null) {
      return yield* notificationNotFoundError("conversation");
    }

    const subject = yield* repository.resolveInboxSubject({
      actorId: input.actor.userId,
      subjectId: candidate.subjectId,
      subjectSlug: candidate.subjectSlug,
      subjectType: candidate.subjectType,
    });

    if (!subject.authorized) {
      return yield* notificationNotFoundError("conversation");
    }

    const closedState = threadClosedState(candidate.status);

    if (closedState !== null) {
      return yield* notificationConflictError(
        closedState === "archived"
          ? "conversation_archived"
          : "conversation_closed"
      );
    }

    const nonce = input.nonce?.trim() ?? "";

    const slug = inboxNoncePattern.test(nonce)
      ? `msg-${nonce}`
      : `msg-${randomUUID()}`;

    return yield* inNotificationTransaction(
      "send_message",
      Effect.gen(function* sendInboxMessageTransaction() {
        const outcome = yield* writes.createInboxMessage({
          actorId: input.actor.userId,
          attachments: input.attachments,
          body: input.body,
          now: input.now,
          slug,
          threadId: candidate.id,
        });

        yield* recordNotificationAudits(outcome.auditEvents, "send_message");

        return { duplicate: outcome.duplicate, message: outcome.message };
      })
    );
  }
);

export const readInboxContexts = Effect.fn("notifications.readInboxContexts")(
  function* readInboxContexts(input: { actor: Actor }) {
    yield* studentGuard(input.actor, "read");
    const repository = yield* InboxReadsRepository;

    const candidates = yield* repository.listInboxContextCandidates({
      actorId: input.actor.userId,
    });

    const items: InboxContextView[] = [];

    for (const candidate of candidates) {
      const subject = yield* repository.resolveInboxSubject({
        actorId: input.actor.userId,
        subjectId: candidate.subjectId,
        subjectSlug: candidate.subjectSlug,
        subjectType: candidate.subjectType,
      });

      if (!subject.authorized || subject.audience === null) {
        continue;
      }

      if (
        items.some(
          (item) =>
            item.subjectType === candidate.subjectType &&
            item.subjectSlug === subject.subjectSlug
        )
      ) {
        continue;
      }

      const existing = yield* repository.findInboxThreadBySubject({
        audienceId: subject.audience.userId,
        subjectId: subject.subjectId,
        subjectType: candidate.subjectType,
        userId: input.actor.userId,
      });

      items.push({
        contextLabel: subject.contextLabel,
        existingThreadSlug: existing?.slug ?? null,
        label: subject.threadTitle,
        subjectSlug: subject.subjectSlug,
        subjectType: candidate.subjectType,
      });
    }

    return items.slice(0, 8);
  }
);

export const startOrResumeInboxThread = Effect.fn(
  "notifications.startOrResumeInboxThread"
)(function* startOrResumeInboxThread(input: {
  actor: Actor;
  now: Date;
  subjectSlug: string;
  subjectType: string;
}) {
  yield* studentGuard(input.actor, "update");
  const category = inboxCategoryForSubject(input.subjectType);

  if (category === null || input.subjectType === "announcement") {
    return {
      kind: "unavailable",
      reason:
        "This record is not available for a conversation on your account.",
    } satisfies InboxStartResult;
  }

  const repository = yield* InboxReadsRepository;
  const writes = yield* InboxWritesRepository;

  const subject = yield* repository.resolveInboxSubject({
    actorId: input.actor.userId,
    subjectId: null,
    subjectSlug: input.subjectSlug,
    subjectType: input.subjectType,
  });

  if (!subject.authorized) {
    return {
      kind: "unavailable",
      reason:
        "This record is not available for a conversation on your account.",
    } satisfies InboxStartResult;
  }

  if (subject.audience === null) {
    return {
      kind: "unavailable",
      reason:
        "This record has no assigned staff member yet. A conversation can start when an adviser or reviewer is assigned.",
    } satisfies InboxStartResult;
  }

  const existing = yield* repository.findInboxThreadBySubject({
    audienceId: subject.audience.userId,
    subjectId: subject.subjectId,
    subjectType: input.subjectType,
    userId: input.actor.userId,
  });

  if (existing !== null) {
    return {
      created: false,
      kind: "thread",
      label: subject.contextLabel,
      slug: existing.slug,
    } satisfies InboxStartResult;
  }

  const { audience } = subject;

  const created = yield* inNotificationTransaction(
    "start_conversation",
    Effect.gen(function* startOrResumeInboxThreadTransaction() {
      const outcome = yield* writes.createInboxThread({
        actorId: input.actor.userId,
        audience,
        now: input.now,
        subjectId: subject.subjectId,
        subjectSlug: subject.subjectSlug,
        subjectType: input.subjectType,
        title: subject.threadTitle,
      });

      yield* recordNotificationAudits(
        outcome.auditEvents,
        "start_conversation"
      );

      return { slug: outcome.slug };
    })
  );

  return {
    created: true,
    kind: "thread",
    label: subject.contextLabel,
    slug: created.slug,
  } satisfies InboxStartResult;
});

export const readAnnouncementInquiryContext = Effect.fn(
  "notifications.readAnnouncementInquiryContext"
)(function* readAnnouncementInquiryContext(input: {
  actor: Actor;
  announcementSlug: string;
  now: Date;
}) {
  yield* studentGuard(input.actor, "read");
  const repository = yield* InboxReadsRepository;

  const subject = yield* repository.resolveInboxSubject({
    actorId: input.actor.userId,
    now: input.now,
    purpose: "inquiry",
    subjectId: null,
    subjectSlug: input.announcementSlug,
    subjectType: "announcement",
  });

  if (!subject.authorized || subject.audience === null) {
    return {
      kind: "unavailable",
      reason:
        "This announcement is not available for a question on your account.",
    } satisfies AnnouncementInquiryContextResult;
  }

  const existing = yield* repository.findInboxThreadBySubject({
    audienceId: subject.audience.userId,
    subjectId: subject.subjectId,
    subjectType: "announcement",
    userId: input.actor.userId,
  });

  return {
    kind: "ready",
    value: {
      authorName: subject.audience.name,
      authorRole: subject.audience.role,
      contextLabel: subject.contextLabel,
      existingThreadSlug: existing?.slug ?? null,
      existingThreadStatus: existing?.status ?? null,
      recordHref:
        subject.recordHref ??
        `/student/announcements/${encodeURIComponent(subject.subjectSlug)}`,
      subjectSlug: subject.subjectSlug,
      title: subject.threadTitle,
    },
  } satisfies AnnouncementInquiryContextResult;
});

export const startAnnouncementInquiry = Effect.fn(
  "notifications.startAnnouncementInquiry"
)(function* startAnnouncementInquiry(input: {
  actor: Actor;
  announcementSlug: string;
  body: string;
  messageNonce: string | null;
  now: Date;
}) {
  yield* studentGuard(input.actor, "update");

  if (input.body.length > inboxBodyMaxLength) {
    return yield* notificationValidationError("message_too_long");
  }

  if (input.body.trim().length === 0) {
    return yield* notificationValidationError("message_required");
  }

  const repository = yield* InboxReadsRepository;
  const writes = yield* InboxWritesRepository;

  const subject = yield* repository.resolveInboxSubject({
    actorId: input.actor.userId,
    now: input.now,
    purpose: "inquiry",
    subjectId: null,
    subjectSlug: input.announcementSlug,
    subjectType: "announcement",
  });

  if (!subject.authorized || subject.audience === null) {
    return {
      kind: "unavailable",
      reason:
        "This announcement is not available for a question on your account.",
    } satisfies AnnouncementInquiryStartResult;
  }

  const nonce = input.messageNonce?.trim() ?? "";

  const messageSlug = inboxNoncePattern.test(nonce)
    ? `msg-${nonce}`
    : `msg-${randomUUID()}`;

  const { audience } = subject;

  const saved = yield* inNotificationTransaction(
    "send_question",
    Effect.gen(function* startAnnouncementInquiryTransaction() {
      const outcome = yield* writes.saveAnnouncementInquiry({
        actorId: input.actor.userId,
        audience,
        body: input.body,
        messageSlug,
        now: input.now,
        subjectId: subject.subjectId,
        subjectSlug: subject.subjectSlug,
        title: subject.threadTitle,
      });

      yield* recordNotificationAudits(outcome.auditEvents, "send_question");

      return {
        created: outcome.created,
        message: outcome.message,
        slug: outcome.slug,
      };
    })
  );

  return {
    kind: "thread",
    value: {
      authorName: subject.audience.name,
      contextLabel: subject.contextLabel,
      created: saved.created,
      messageId: saved.message.id,
      slug: saved.slug,
      title: subject.threadTitle,
    },
  } satisfies AnnouncementInquiryStartResult;
});

export const openInboxAttachment = Effect.fn(
  "notifications.openInboxAttachment"
)(function* openInboxAttachment(input: {
  actor: Actor;
  fileId: string;
  threadSlug: string;
}) {
  yield* studentGuard(input.actor, "read");
  const repository = yield* InboxReadsRepository;

  const candidate = yield* repository.findInboxThread({
    threadSlug: input.threadSlug,
    userId: input.actor.userId,
  });

  if (candidate === null) {
    return yield* notificationNotFoundError("file");
  }

  const subject = yield* repository.resolveInboxSubject({
    actorId: input.actor.userId,
    subjectId: candidate.subjectId,
    subjectSlug: candidate.subjectSlug,
    subjectType: candidate.subjectType,
  });

  if (!subject.authorized) {
    return yield* notificationNotFoundError("file");
  }

  const file = yield* repository.findInboxAttachment({
    fileId: input.fileId,
    threadId: candidate.id,
  });

  if (file === null) {
    return yield* notificationNotFoundError("file");
  }

  return file;
});
