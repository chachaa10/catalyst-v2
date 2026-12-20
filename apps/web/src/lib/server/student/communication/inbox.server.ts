import { createHash, randomUUID } from "node:crypto";

import {
	FileStorage,
	checkUpload,
	detectFileType,
	maxFileBytes,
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
import {
	unavailableError,
	validationError,
} from "@catalyst-v2/core/shared/errors";
import { Effect, Option, Schema } from "effect";

import { formatStudentDateTime } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
	failureOf,
	fieldFailure,
	rawTextOf,
	trimmedTextOf,
} from "./form.server.ts";
import type {
	InboxAttachmentData,
	InboxContextData,
	InboxFilterInput,
	InboxListData,
	InboxMessageData,
	InboxSendSuccess,
	InboxStartSuccess,
	InboxThreadData,
} from "#lib/features/student/communication/types.ts";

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
	const cleaned = base.replaceAll(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, 200);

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

export const inboxThreadHref = (slug: string, filters: InboxFilterInput) =>
	`/student/inbox/${encodeURIComponent(slug)}${inboxQueryString(filters)}`;

const mapList = (view: InboxListView): InboxListData => ({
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

const mapContexts = (contexts: readonly InboxContextView[]): InboxContextData[] =>
	contexts.map((context) => ({
		contextLabel: context.contextLabel,
		existingThreadSlug: context.existingThreadSlug,
		label: context.label,
		subjectSlug: context.subjectSlug,
		subjectType: context.subjectType,
	}));

const mapThread = (
	thread: InboxThreadView,
	threadSlug: string
): InboxThreadData => {
	const attachmentData = (
		items: InboxThreadView["messages"][number]["attachments"]
	): InboxAttachmentData[] =>
		items.map((attachment) => ({
			fileName: attachment.fileName,
			href: `/student/inbox/${encodeURIComponent(threadSlug)}/files/${encodeURIComponent(attachment.id)}`,
			id: attachment.id,
			mimeType: attachment.mimeType,
			sizeBytes: attachment.sizeBytes,
		}));

	return {
		canReply: thread.canReply,
		closedReason: thread.closedReason,
		contextLabel: thread.contextLabel,
		id: thread.id,
		messages: thread.messages.map(
			(message): InboxMessageData => ({
				attachments: attachmentData(message.attachments),
				body: message.body,
				createdAt: message.createdAt,
				id: message.id,
				isOwn: message.isOwn,
				senderId: message.senderId,
				senderName: message.senderName,
				senderRole: message.senderRole,
			})
		),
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

	const search = Schema.decodeOption(inboxSearchSchema)(
		filters.query ?? ""
	);

	const view = Schema.decodeUnknownOption(inboxViewSchema)(
		filters.view ?? ""
	);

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
}): Promise<InboxPageRead> => {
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
		return { kind: "error", message: diagnose(listResult.error).message };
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
			Schema.decodeUnknownEffect(inboxAboutSchema, { errors: "all" })(raw)
		);

		if (!decoded.ok) {
			start = {
				kind: "unavailable",
				reason: "That conversation link is not valid.",
			};
		} else {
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
		}
	}

	return {
		contexts,
		kind: "ready",
		list: mapList(listResult.value),
		start,
	};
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
	filters: InboxFilterInput;
	threadSlug: string;
}): Promise<InboxThreadPageRead> => {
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
			return { kind: "notFound" };
		}

		return { kind: "error", message: failure.message };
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
		thread: mapThread(threadResult.value, input.threadSlug),
	};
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
	filters: InboxFilterInput;
	formData: FormData;
}): Promise<InboxStartOutcome> => {
	const raw = {
		subjectSlug: trimmedTextOf(input.formData, "subjectSlug"),
		subjectType: trimmedTextOf(input.formData, "subjectType"),
	};
	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(inboxStartSchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return failureOf(decoded.error, "start", {
			subjectSlug: "record",
			subjectType: "record type",
		});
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
		return failureOf(result.error, "start");
	}

	if (result.value.kind === "unavailable") {
		return {
			failure: { error: result.value.reason, intent: "start" },
			ok: false,
			status: 400,
		};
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
			redirectTo: inboxThreadHref(slug, input.filters),
			slug,
			text,
			title,
		},
	};
};

interface PreparedUpload {
	bytes: Uint8Array;
	meta: InboxAttachmentMetaInput;
}

const prepareUploads = (files: readonly File[]) =>
	Effect.gen(function* prepareUploadsEffect() {
		if (files.length > 3) {
			return yield* validationError("Attach up to 3 files.");
		}

		const prepared: PreparedUpload[] = [];

		for (const file of files) {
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
			}).problems;

			if (problem !== undefined) {
				return yield* validationError(problem);
			}

			const bytes = yield* Effect.tryPromise({
				catch: () =>
					validationError("Could not read the attached file. Try again."),
				try: async () => new Uint8Array(await file.arrayBuffer()),
			});

			if (
				bytes.byteLength !== file.size ||
				detectFileType(bytes) !== mimeType
			) {
				return yield* validationError(
					"The file contents do not match its type. Choose a PDF, JPG or PNG file."
				);
			}

			prepared.push({
				bytes,
				meta: {
					checksumSha256: createHash("sha256").update(bytes).digest("hex"),
					fileName: sanitizeFileName(file.name),
					mimeType,
					sizeBytes: file.size,
					storageKey: storageKeyFor(),
				},
			});
		}

		return prepared;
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

const uploadPrepared = (prepared: readonly PreparedUpload[]) =>
	Effect.gen(function* uploadInboxAttachments() {
		const storage = yield* FileStorage;

		return yield* Effect.forEach(
			prepared,
			(upload) =>
				storage
					.upload({
						bytes: upload.bytes,
						contentType: upload.meta.mimeType,
						key: upload.meta.storageKey,
					})
					.pipe(
						Effect.mapError(() =>
							unavailableError(
								"Could not store the attached file. Try again."
							)
						)
					),
			{ concurrency: 1 }
		);
	});

export const sendMessageFromForm = async (input: {
	actor: Actor;
	formData: FormData;
	threadSlug: string;
}): Promise<InboxSendOutcome> => {
	const raw = {
		body: rawTextOf(input.formData, "body"),
		nonce: trimmedTextOf(input.formData, "nonce"),
		threadSlug: input.threadSlug,
	};
	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(inboxSendSchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return failureOf(decoded.error, "send", {
			body: "message",
			threadSlug: "conversation",
		});
	}

	const files = input.formData
		.getAll("attachments")
		.filter(
			(value): value is File => value instanceof File && value.size > 0
		);

	if (files.length > 3) {
		return fieldFailure("Attach up to 3 files.", "send", "attachments");
	}

	const prepared = await runServerEffect(prepareUploads(files));

	if (!prepared.ok) {
		return fieldFailure(
			diagnose(prepared.error).message,
			"send",
			"attachments"
		);
	}

	const attachmentDecoded = await runServerEffect(
		Schema.decodeEffect(inboxAttachmentsSchema, { errors: "all" })(
			prepared.value.map((upload) => upload.meta)
		)
	);

	if (!attachmentDecoded.ok) {
		return failureOf(attachmentDecoded.error, "send", {
			attachments: "attachments",
		});
	}

	if (prepared.value.length > 0) {
		const uploaded = await runServerEffect(uploadPrepared(prepared.value));

		if (!uploaded.ok) {
			return fieldFailure(
				diagnose(uploaded.error).message,
				"send",
				"attachments"
			);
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
		return failureOf(result.error, "send", { body: "message" });
	}

	const message = result.value.message;
	const names = message.attachments.map((attachment) => attachment.fileName);
	const count = names.length;
	const duplicate = result.value.duplicate;
	const title = duplicate ? "Message already sent" : "Message sent";
	const text = duplicate
		? `This message was already sent at ${formatStudentDateTime(message.createdAt)}${
				count > 0
					? ` with ${count} attachment${count === 1 ? "" : "s"}.`
					: "."
			}`
		: `Message sent at ${formatStudentDateTime(message.createdAt)}${
				count > 0
					? ` with ${count} attachment${count === 1 ? "" : "s"} (${names.join(", ")}).`
					: "."
			} It is now in the conversation.`;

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
	};
};

export type InboxAttachmentOutcome =
	| {
			readonly ok: true;
			readonly value: { fileName: string; storageKey: string };
	  }
	| { readonly ok: false; readonly message: string; readonly status: number };

export const openInboxAttachmentForStudent = async (input: {
	actor: Actor;
	fileId: string;
	threadSlug: string;
}): Promise<InboxAttachmentOutcome> => {
	const result = await runServerEffect(
		openInboxAttachment({
			actor: input.actor,
			fileId: input.fileId,
			threadSlug: input.threadSlug,
		})
	);

	if (result.ok) {
		return { ok: true, value: result.value };
	}

	const failure = diagnose(result.error);

	if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
		return {
			message: "The file is not available.",
			ok: false,
			status: 404,
		};
	}

	return {
		message: "Could not load the attached file. Try again.",
		ok: false,
		status: 503,
	};
};
