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
  InboxContextView,
  InboxListView,
  InboxMessageView,
  InboxStartResult,
  InboxThreadListItem,
  InboxThreadView,
} from "@core/modules/notifications/domain/inbox-types";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import {
  notificationConflictError,
  notificationErrorFromIdentity,
  notificationForbiddenError,
  notificationNotFoundError,
  notificationValidationError,
} from "./notification-errors";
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
  Effect.gen(function* studentGuardEffect() {
    yield* accountGuard(actor, action);

    if (actor.role !== "student") {
      return yield* notificationForbiddenError("student_account_only");
    }
  });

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

      if (view === "unread" && candidate.unreadCount === 0) {
        continue;
      }

      if (view === "closed" && candidate.status === "open") {
        continue;
      }

      if (category !== null && subject.category !== category) {
        continue;
      }

      const title = candidate.title?.trim() || subject.threadTitle;

      const lastMessagePreview = previewMessageBody(
        candidate.lastMessage?.body ?? "",
        120
      );

      const lastMessageAt =
        candidate.lastMessage?.createdAt ?? candidate.updatedAt;

      const participantNames = candidate.participants
        .filter((participant) => participant.userId !== input.actor.userId)
        .map((participant) => participant.name);

      if (needle.length > 0) {
        const haystack = [
          title,
          subject.contextLabel,
          candidate.subjectSlug ?? "",
          ...participantNames,
          candidate.lastMessage?.senderName ?? "",
          lastMessagePreview,
        ]
          .join(" ")
          .toLowerCase();

        if (!haystack.includes(needle)) {
          continue;
        }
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

    const [messages] = yield* Effect.all(
      [
        repository.listInboxMessages({ threadId: candidate.id }),
        writes.markInboxThreadRead({
          now: input.now,
          threadId: candidate.id,
          userId: input.actor.userId,
        }),
      ],
      { concurrency: "unbounded" }
    );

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
      title: candidate.title?.trim() || subject.threadTitle,
    } satisfies InboxThreadView;
  }
);

const validateAttachments = (
  attachments: readonly InboxAttachmentMetaInput[]
) =>
  Effect.gen(function* validateAttachmentsEffect() {
    if (attachments.length > inboxAttachmentLimit) {
      return yield* notificationValidationError("attachment_limit");
    }

    for (const attachment of attachments) {
      const mimeType = attachment.mimeType.trim().toLowerCase();

      if (
        !isInboxAttachmentMimeType(mimeType) ||
        !inboxAttachmentMimeTypes.some((type) => type === mimeType)
      ) {
        return yield* notificationValidationError("attachment_mime_invalid");
      }

      if (
        attachment.fileName.trim().length === 0 ||
        attachment.fileName.length > 255
      ) {
        return yield* notificationValidationError("attachment_name_missing");
      }

      if (!inboxAttachmentStorageKeyPattern.test(attachment.storageKey)) {
        return yield* notificationValidationError(
          "attachment_storage_key_invalid"
        );
      }

      if (!inboxChecksumPattern.test(attachment.checksumSha256)) {
        return yield* notificationValidationError(
          "attachment_checksum_invalid"
        );
      }

      if (
        !Number.isInteger(attachment.sizeBytes) ||
        attachment.sizeBytes <= 0
      ) {
        return yield* notificationValidationError("attachment_empty");
      }

      if (attachment.sizeBytes > maxFileBytes) {
        return yield* notificationValidationError("attachment_too_large");
      }
    }
  });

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
      writes.createInboxMessage({
        actorId: input.actor.userId,
        attachments: input.attachments,
        body: input.body,
        now: input.now,
        slug,
        threadId: candidate.id,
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

  const created = yield* inNotificationTransaction(
    "start_conversation",
    writes.createInboxThread({
      actorId: input.actor.userId,
      audience: subject.audience,
      now: input.now,
      subjectId: subject.subjectId,
      subjectSlug: subject.subjectSlug,
      subjectType: input.subjectType,
      title: subject.threadTitle,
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

  const saved = yield* inNotificationTransaction(
    "send_question",
    writes.saveAnnouncementInquiry({
      actorId: input.actor.userId,
      audience: subject.audience,
      body: input.body,
      messageSlug,
      now: input.now,
      subjectId: subject.subjectId,
      subjectSlug: subject.subjectSlug,
      title: subject.threadTitle,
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
