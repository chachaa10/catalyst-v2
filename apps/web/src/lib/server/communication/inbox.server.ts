import { createHash, randomUUID } from "node:crypto";

import {
  checkUpload,
  detectFileType,
  maxFileBytes,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  inboxAboutSchema,
  inboxAttachmentsSchema,
  inboxCategorySchema,
  inboxSearchSchema,
  inboxSendSchema,
  inboxStartSchema,
  inboxViewSchema,
  openInboxAttachment,
  readInboxContexts,
  readInboxList,
  readInboxThread,
  sendInboxMessage,
  startOrResumeInboxThread,
} from "@catalyst-v2/core/notifications";
import type {
  InboxAttachmentMetaInput,
  InboxContextView,
  InboxListView,
  InboxStartResult,
  InboxThreadView,
} from "@catalyst-v2/core/notifications";
import { validationError } from "@catalyst-v2/core/shared/errors";
import { Effect, Option, Result, Schema } from "effect";

import type {
  InboxContextData,
  InboxFilterInput,
  InboxListData,
  InboxSendSuccess,
  InboxStartSuccess,
  InboxThreadData,
} from "#lib/features/student/communication/types.ts";
import { formatStudentDateTime } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { deleteStoredFiles } from "#lib/server/storage-cleanup.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

import {
  failureOf,
  fieldFailure,
  rawTextOf,
  trimmedTextOf,
} from "./form.server.ts";

const inboxAttachmentMimes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const mimeFromName = (fileName: string) => {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".pdf")) {
    return "application/pdf";
  }

  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return "image/jpeg";
  }

  if (lower.endsWith(".png")) {
    return "image/png";
  }

  return null;
};

const normalizedMime = (declaredType: string, fileName: string) => {
  const lowered = declaredType.trim().toLowerCase();

  if (inboxAttachmentMimes.has(lowered)) {
    return lowered;
  }

  if (lowered === "image/jpg") {
    return "image/jpeg";
  }

  return mimeFromName(fileName);
};

const sanitizeFileName = (value: string) => {
  const base = value.split(/[/\\]/u).at(-1) ?? "";

  const cleaned = base
    .replaceAll(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, 200);

  return cleaned.length > 0 ? cleaned : "attachment";
};

const storageKeyFor = () => {
  const month = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${month}/${randomUUID()}`;
};

export const inboxQueryString = (input: InboxFilterInput) => {
  const params = new URLSearchParams();
  const view = input.view?.trim() ?? "";
  const category = input.category?.trim() ?? "";
  const query = input.query?.trim() ?? "";

  if (view === "unread" || view === "closed") {
    params.set("view", view);
  }

  if (
    category === "applications" ||
    category === "ojt" ||
    category === "support"
  ) {
    params.set("category", category);
  }

  if (query.length > 0) {
    params.set("q", query);
  }

  const text = params.toString();

  return text.length > 0 ? `?${text}` : "";
};

export const inboxThreadHref = (
  slug: string,
  filters: InboxFilterInput,
  basePath = "/student/inbox"
) => `${basePath}/${encodeURIComponent(slug)}${inboxQueryString(filters)}`;

const mapList = (view: InboxListView) => ({
  category: view.category,
  items: view.items.map((item) => ({
    category: item.category,
    contextLabel: item.contextLabel,
    id: item.id,
    lastMessageAt: item.lastMessageAt,
    lastMessagePreview: item.lastMessagePreview,
    participantNames: item.participantNames,
    recordHref: item.recordHref,
    slug: item.slug,
    status: item.status,
    title: item.title,
    unreadCount: item.unreadCount,
  })),
  search: view.search,
  view: view.view,
});

const mapContexts = (contexts: readonly InboxContextView[]) =>
  contexts.map((context) => ({
    contextLabel: context.contextLabel,
    existingThreadSlug: context.existingThreadSlug,
    label: context.label,
    subjectSlug: context.subjectSlug,
    subjectType: context.subjectType,
  }));

const mapThread = (
  thread: InboxThreadView,
  threadSlug: string,
  basePath = "/student/inbox"
) => {
  const attachmentData = (
    items: InboxThreadView["messages"][number]["attachments"]
  ) =>
    items.map((attachment) => ({
      fileName: attachment.fileName,
      href: `${basePath}/${encodeURIComponent(threadSlug)}/files/${encodeURIComponent(attachment.id)}`,
      id: attachment.id,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
    }));

  return {
    canAttach: thread.canAttach,
    canReply: thread.canReply,
    closedReason: thread.closedReason,
    contextLabel: thread.contextLabel,
    id: thread.id,
    messages: thread.messages.map((message) => ({
      attachments: attachmentData(message.attachments),
      body: message.body,
      createdAt: message.createdAt,
      id: message.id,
      isOwn: message.isOwn,
      senderId: message.senderId,
      senderName: message.senderName,
      senderRole: message.senderRole,
    })),
    participants: thread.participants.map((participant) => ({
      name: participant.name,
      participantRole: participant.participantRole,
      role: participant.role,
      userId: participant.userId,
    })),
    recordHref: thread.recordHref,
    slug: thread.slug,
    status: thread.status,
    subjectSlug: thread.subjectSlug,
    subjectType: thread.subjectType,
    title: thread.title,
  };
};

export type InboxPageRead =
  | {
      readonly kind: "ready";
      readonly list: InboxListData;
      readonly contexts: InboxContextData[];
      readonly start: InboxStartResult | null;
    }
  | { readonly kind: "error"; readonly message: string };

const decodeInboxFilters = (filters: InboxFilterInput) => {
  const category = Schema.decodeUnknownOption(inboxCategorySchema)(
    filters.category ?? ""
  );

  const search = Schema.decodeOption(inboxSearchSchema)(filters.query ?? "");

  const view = Schema.decodeUnknownOption(inboxViewSchema)(filters.view ?? "");

  return {
    category: Option.isSome(category) ? category.value : null,
    query: Option.isSome(search) ? search.value : "",
    view: Option.isSome(view) ? view.value : "all",
  };
};

export const readInboxPage = async (input: {
  about: string | null;
  actor: Actor;
  filters: InboxFilterInput;
}) => {
  const filters = decodeInboxFilters(input.filters);

  const [listResult, contextsResult] = await Promise.all([
    runServerEffect(
      readInboxList({
        actor: input.actor,
        category: filters.category,
        search: filters.query,
        view: filters.view,
      })
    ),
    runServerEffect(readInboxContexts({ actor: input.actor })),
  ]);

  if (!listResult.ok) {
    return {
      kind: "error",
      message: diagnose(listResult.error).message,
    } satisfies InboxPageRead;
  }

  const contexts: InboxContextData[] = contextsResult.ok
    ? mapContexts(contextsResult.value)
    : [];

  let start: InboxStartResult | null = null;
  const about = input.about?.trim() ?? "";

  if (about.length > 0) {
    const separator = about.indexOf(":");

    const raw =
      separator <= 0
        ? { subjectSlug: "", subjectType: "" }
        : {
            subjectSlug: about.slice(separator + 1).trim(),
            subjectType: about.slice(0, separator).trim(),
          };

    const decoded = await runServerEffect(
      Schema.decodeEffect(inboxAboutSchema, { errors: "all" })(raw)
    );

    if (decoded.ok) {
      const started = await runServerEffect(
        startOrResumeInboxThread({
          actor: input.actor,
          now: new Date(),
          subjectSlug: decoded.value.subjectSlug,
          subjectType: decoded.value.subjectType,
        })
      );

      start = started.ok
        ? started.value
        : {
            kind: "unavailable",
            reason: diagnose(started.error).message,
          };
    } else {
      start = {
        kind: "unavailable",
        reason: "That conversation link is not valid.",
      };
    }
  }

  return {
    contexts,
    kind: "ready",
    list: mapList(listResult.value),
    start,
  } satisfies InboxPageRead;
};

export type InboxThreadListRead =
  | { readonly kind: "ready"; readonly value: InboxListData }
  | { readonly kind: "error"; readonly message: string };

export type InboxThreadPageRead =
  | {
      readonly kind: "ready";
      readonly thread: InboxThreadData;
      readonly list: InboxThreadListRead;
    }
  | { readonly kind: "notFound" }
  | { readonly kind: "error"; readonly message: string };

export const readThreadPage = async (input: {
  actor: Actor;
  basePath?: string;
  filters: InboxFilterInput;
  threadSlug: string;
}) => {
  const threadResult = await runServerEffect(
    readInboxThread({
      actor: input.actor,
      now: new Date(),
      threadSlug: input.threadSlug,
    })
  );

  if (!threadResult.ok) {
    const failure = diagnose(threadResult.error);

    if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
      return { kind: "notFound" } satisfies InboxThreadPageRead;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies InboxThreadPageRead;
  }

  const filters = decodeInboxFilters(input.filters);

  const listResult = await runServerEffect(
    readInboxList({
      actor: input.actor,
      category: filters.category,
      search: filters.query,
      view: filters.view,
    })
  );

  const list: InboxThreadListRead = listResult.ok
    ? { kind: "ready", value: mapList(listResult.value) }
    : { kind: "error", message: diagnose(listResult.error).message };

  return {
    kind: "ready",
    list,
    thread: mapThread(
      threadResult.value,
      input.threadSlug,
      input.basePath ?? "/student/inbox"
    ),
  } satisfies InboxThreadPageRead;
};

export type InboxStartOutcome =
  | { readonly ok: true; readonly value: InboxStartSuccess }
  | {
      readonly failure: {
        readonly error: string;
        readonly intent: string;
      };
      readonly ok: false;
      readonly status: number;
    };

export const startConversationFromForm = async (input: {
  actor: Actor;
  basePath?: string;
  filters: InboxFilterInput;
  formData: FormData;
}) => {
  const raw = {
    subjectSlug: trimmedTextOf(input.formData, "subjectSlug"),
    subjectType: trimmedTextOf(input.formData, "subjectType"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(inboxStartSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return failureOf(decoded.error, "start", {
      subjectSlug: "record",
      subjectType: "record type",
    }) satisfies InboxStartOutcome;
  }

  const result = await runServerEffect(
    startOrResumeInboxThread({
      actor: input.actor,
      now: new Date(),
      subjectSlug: decoded.value.subjectSlug,
      subjectType: decoded.value.subjectType,
    })
  );

  if (!result.ok) {
    return failureOf(result.error, "start") satisfies InboxStartOutcome;
  }

  if (result.value.kind === "unavailable") {
    return {
      failure: { error: result.value.reason, intent: "start" },
      ok: false,
      status: 400,
    } satisfies InboxStartOutcome;
  }

  const { created, label, slug } = result.value;
  const title = created ? "Conversation started" : "Conversation opened";

  const text = created
    ? `Started a conversation about ${label}.`
    : `Opened the existing conversation about ${label}.`;

  return {
    ok: true,
    value: {
      created,
      label,
      redirectTo: inboxThreadHref(
        slug,
        input.filters,
        input.basePath ?? "/student/inbox"
      ),
      slug,
      text,
      title,
    },
  } satisfies InboxStartOutcome;
};

interface PreparedUpload {
  bytes: Uint8Array;
  meta: InboxAttachmentMetaInput;
}

const prepareUpload = (file: File) =>
  Effect.gen(function* prepareUploadEffect() {
    const mimeType = normalizedMime(file.type, file.name);

    if (mimeType === null) {
      return yield* validationError("Upload a PDF, JPG, or PNG file.");
    }

    if (file.size > maxFileBytes) {
      return yield* validationError("Each file must be 10 MB or smaller.");
    }

    const [problem] = checkUpload({
      declaredType: mimeType,
      sizeBytes: file.size,
      type: "other",
    }).codes;

    if (problem !== undefined) {
      return yield* validationError(uploadProblemMessageOf(problem));
    }

    const bytes = yield* Effect.tryPromise({
      catch: () =>
        validationError("Could not read the attached file. Try again."),
      try: async () => new Uint8Array(await file.arrayBuffer()),
    });

    if (bytes.byteLength !== file.size || detectFileType(bytes) !== mimeType) {
      return yield* validationError(
        "The file contents do not match its type. Choose a PDF, JPG or PNG file."
      );
    }

    return {
      bytes,
      meta: {
        checksumSha256: createHash("sha256").update(bytes).digest("hex"),
        fileName: sanitizeFileName(file.name),
        mimeType,
        sizeBytes: file.size,
        storageKey: storageKeyFor(),
      },
    } satisfies PreparedUpload;
  });

const prepareUploads = (files: readonly File[]) =>
  Effect.gen(function* prepareUploadsEffect() {
    if (files.length > 3) {
      return yield* validationError("Attach up to 3 files.");
    }

    return yield* Effect.forEach(files, prepareUpload, { concurrency: 1 });
  });

export type InboxSendOutcome =
  | { readonly ok: true; readonly value: InboxSendSuccess }
  | {
      readonly failure: {
        readonly error: string;
        readonly fieldErrors?: Record<string, string>;
        readonly intent: string;
      };
      readonly ok: false;
      readonly status: number;
    };

const attachmentFailure = (cause: unknown) => {
  const outcome = failureOf(cause, "send");

  return {
    failure: {
      ...outcome.failure,
      fieldErrors: {
        ...outcome.failure.fieldErrors,
        attachments: outcome.failure.error,
      },
    },
    ok: false as const,
    status: outcome.status,
  } satisfies InboxSendOutcome;
};

const uploadPrepared = (prepared: readonly PreparedUpload[]) =>
  Effect.gen(function* uploadInboxAttachments() {
    const uploaded: string[] = [];

    for (const upload of prepared) {
      const stored = yield* uploadStoredFile({
        bytes: upload.bytes,
        contentType: upload.meta.mimeType,
        key: upload.meta.storageKey,
      }).pipe(Effect.result);

      if (Result.isFailure(stored)) {
        yield* deleteStoredFiles(uploaded);

        return yield* stored.failure;
      }

      uploaded.push(upload.meta.storageKey);
    }

    return uploaded;
  });

const attachmentSuffix = (count: number) => (count === 1 ? "" : "s");

const messageTextOf = (input: {
  createdAt: string;
  duplicate: boolean;
  names: readonly string[];
}) => {
  const count = input.names.length;
  const sentAt = formatStudentDateTime(input.createdAt);

  if (input.duplicate) {
    if (count === 0) {
      return `This message was already sent at ${sentAt}.`;
    }

    return `This message was already sent at ${sentAt} with ${count} attachment${attachmentSuffix(count)}.`;
  }

  if (count === 0) {
    return `Message sent at ${sentAt}. It is now in the conversation.`;
  }

  return `Message sent at ${sentAt} with ${count} attachment${attachmentSuffix(count)} (${input.names.join(", ")}). It is now in the conversation.`;
};

export const sendMessageFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  threadSlug: string;
}) => {
  const raw = {
    body: rawTextOf(input.formData, "body"),
    nonce: trimmedTextOf(input.formData, "nonce"),
    threadSlug: input.threadSlug,
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(inboxSendSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return failureOf(decoded.error, "send", {
      body: "message",
      threadSlug: "conversation",
    }) satisfies InboxSendOutcome;
  }

  const files = input.formData
    .getAll("attachments")
    .filter((value): value is File => value instanceof File && value.size > 0);

  if (files.length > 3) {
    return fieldFailure(
      "Attach up to 3 files.",
      "send",
      "attachments"
    ) satisfies InboxSendOutcome;
  }

  const prepared = await runServerEffect(prepareUploads(files));

  if (!prepared.ok) {
    return fieldFailure(
      diagnose(prepared.error).message,
      "send",
      "attachments"
    ) satisfies InboxSendOutcome;
  }

  const attachmentDecoded = await runServerEffect(
    Schema.decodeEffect(inboxAttachmentsSchema, { errors: "all" })(
      prepared.value.map((upload) => upload.meta)
    )
  );

  if (!attachmentDecoded.ok) {
    return failureOf(attachmentDecoded.error, "send", {
      attachments: "attachments",
    }) satisfies InboxSendOutcome;
  }

  if (prepared.value.length > 0) {
    const uploaded = await runServerEffect(uploadPrepared(prepared.value));

    if (!uploaded.ok) {
      return attachmentFailure(uploaded.error);
    }
  }

  const result = await runServerEffect(
    sendInboxMessage({
      actor: input.actor,
      attachments: [...attachmentDecoded.value],
      body: decoded.value.body,
      nonce: decoded.value.nonce ?? null,
      now: new Date(),
      threadSlug: input.threadSlug,
    })
  );

  if (!result.ok) {
    if (prepared.value.length > 0) {
      await runServerEffect(
        deleteStoredFiles(
          prepared.value.map((upload) => upload.meta.storageKey)
        )
      );
    }

    return failureOf(result.error, "send", {
      body: "message",
    }) satisfies InboxSendOutcome;
  }

  const { message } = result.value;
  const names = message.attachments.map((attachment) => attachment.fileName);
  const count = names.length;
  const { duplicate } = result.value;
  const title = duplicate ? "Message already sent" : "Message sent";

  const text = messageTextOf({
    createdAt: message.createdAt,
    duplicate,
    names,
  });

  return {
    ok: true,
    value: {
      attachmentCount: count,
      createdAt: message.createdAt,
      duplicate,
      messageId: message.id,
      text,
      title,
    },
  } satisfies InboxSendOutcome;
};

export type InboxAttachmentOutcome =
  | {
      readonly ok: true;
      readonly value: { fileName: string; storageKey: string };
    }
  | { readonly ok: false; readonly message: string; readonly status: number };

export const openInboxAttachmentForActor = async (input: {
  actor: Actor;
  fileId: string;
  threadSlug: string;
}) => {
  const result = await runServerEffect(
    openInboxAttachment({
      actor: input.actor,
      fileId: input.fileId,
      threadSlug: input.threadSlug,
    })
  );

  if (result.ok) {
    return { ok: true, value: result.value } satisfies InboxAttachmentOutcome;
  }

  const failure = diagnose(result.error);

  if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
    return {
      message: "The file is not available.",
      ok: false,
      status: 404,
    } satisfies InboxAttachmentOutcome;
  }

  return {
    message: "Could not load the attached file. Try again.",
    ok: false,
    status: 503,
  } satisfies InboxAttachmentOutcome;
};

export const openInboxAttachmentForStudent = openInboxAttachmentForActor;
