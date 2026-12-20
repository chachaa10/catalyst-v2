import type { Actor } from "@catalyst-v2/core/identity";
import {
	isStudentNoticeCategoryKey,
	isStudentNoticeView,
	listStudentNotices,
	markStudentNoticeRead,
	markStudentNoticesRead,
	noticeActionSchema,
	noticeQuerySchema,
	normalizeNoticeDate,
	openStudentNotice,
} from "@catalyst-v2/core/notifications";
import type { StudentNoticeItemView } from "@catalyst-v2/core/notifications";
import { Option, Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import { failureOf } from "./form.server.ts";
import type {
	NoticeBulkSuccess,
	NoticeFiltersData,
	NoticeOpenSuccess,
	NoticeReadSuccess,
} from "#lib/features/student/communication/types.ts";

export interface NoticesPageData {
	filters: NoticeFiltersData;
	items: StudentNoticeItemView[];
	unreadCount: number;
}

export type NoticesPageRead =
	| { readonly kind: "ready"; readonly value: NoticesPageData }
	| { readonly kind: "error"; readonly message: string };

export interface NoticeQueryInput {
	category: string | null;
	from: string | null;
	query: string | null;
	to: string | null;
	view: string | null;
}

const decodeNoticesQuery = (query: NoticeQueryInput) => {
	const candidate = {
		category: query.category ?? undefined,
		from: query.from ?? undefined,
		q: query.query ?? undefined,
		to: query.to ?? undefined,
		view: query.view ?? undefined,
	};

	const decoded = Schema.decodeOption(noticeQuerySchema)(candidate);

	return Option.isSome(decoded) ? decoded.value : {};
};

export const readNoticesPage = async (input: {
	actor: Actor;
	query: NoticeQueryInput;
}): Promise<NoticesPageRead> => {
	const query = decodeNoticesQuery(input.query);
	const view = isStudentNoticeView(query.view) ? query.view : "all";
	const category = isStudentNoticeCategoryKey(query.category)
		? query.category
		: null;
	const search = query.q?.trim() ?? "";
	const from = normalizeNoticeDate(query.from) ?? "";
	const to = normalizeNoticeDate(query.to) ?? "";

	const result = await runServerEffect(
		listStudentNotices({
			actor: input.actor,
			category: category ?? "",
			from: from.length > 0 ? from : null,
			search,
			to: to.length > 0 ? to : null,
			view,
		})
	);

	if (!result.ok) {
		return { kind: "error", message: diagnose(result.error).message };
	}

	return {
		kind: "ready",
		value: {
			filters: { category, from, search, to, view },
			items: result.value.items,
			unreadCount: result.value.unreadCount,
		},
	};
};

const decodeNoticeAction = async (formData: FormData) => {
	const noticeId = formData.get("noticeId");
	const raw = {
		noticeId: typeof noticeId === "string" ? noticeId.trim() : "",
	};
	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(noticeActionSchema, { errors: "all" })(raw)
	);

	return decoded;
};

export type NoticeActionOutcome<T> =
	| { readonly ok: true; readonly value: T }
	| {
			readonly failure: {
				readonly error: string;
				readonly intent: string;
			};
			readonly ok: false;
			readonly status: number;
	  };

export const markNoticeReadFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<NoticeActionOutcome<{ marked: NoticeReadSuccess }>> => {
	const decoded = await decodeNoticeAction(input.formData);

	if (!decoded.ok) {
		return failureOf(decoded.error, "read", { noticeId: "notification" });
	}

	const result = await runServerEffect(
		markStudentNoticeRead({
			actor: input.actor,
			noticeId: decoded.value.noticeId,
			now: new Date(),
		})
	);

	if (!result.ok) {
		return failureOf(result.error, "read");
	}

	const { changed, title } = result.value;
	const value: NoticeReadSuccess = {
		changed,
		noticeTitle: title,
		text: changed
			? `Marked "${title}" as read. The related task stays pending.`
			: `"${title}" was already read. The related task stays pending.`,
		title: changed ? "Notification marked as read" : "Notification already read",
	};

	return { ok: true, value: { marked: value } };
};

export const markAllNoticesReadFromForm = async (input: {
	actor: Actor;
}): Promise<NoticeActionOutcome<{ bulk: NoticeBulkSuccess }>> => {
	const result = await runServerEffect(
		markStudentNoticesRead({
			actor: input.actor,
			now: new Date(),
		})
	);

	if (!result.ok) {
		return failureOf(result.error, "mark-all");
	}

	const { count } = result.value;
	const value: NoticeBulkSuccess = {
		count,
		text:
			count === 0
				? "No unread notifications to mark. Related tasks stay pending."
				: `Marked ${count} notification${count === 1 ? "" : "s"} as read. Related tasks stay pending.`,
		title: count === 0 ? "No unread notifications" : "Unread notifications cleared",
	};

	return { ok: true, value: { bulk: value } };
};

export const openNoticeFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<NoticeActionOutcome<{ opened: NoticeOpenSuccess }>> => {
	const decoded = await decodeNoticeAction(input.formData);

	if (!decoded.ok) {
		return failureOf(decoded.error, "open", { noticeId: "notification" });
	}

	const result = await runServerEffect(
		openStudentNotice({
			actor: input.actor,
			noticeId: decoded.value.noticeId,
			now: new Date(),
		})
	);

	if (!result.ok) {
		return failureOf(result.error, "open");
	}

	const { changed, href, title } = result.value;
	const value: NoticeOpenSuccess = {
		changed,
		href,
		noticeTitle: title,
		text:
			href !== null
				? changed
					? `Marked "${title}" as read. The related task stays pending.`
					: `"${title}" was already read. The related task stays pending.`
				: changed
					? `This record is not available in the portal. Marked "${title}" as read. The related task stays pending.`
					: `This record is not available in the portal. "${title}" was already read. The related task stays pending.`,
		title: changed ? "Notification opened" : "Notification already read",
	};

	return { ok: true, value: { opened: value } };
};
