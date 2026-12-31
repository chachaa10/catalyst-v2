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

import type {
  NoticeBulkSuccess,
  NoticeFiltersData,
  NoticeOpenSuccess,
  NoticeReadSuccess,
} from "#lib/features/student/communication/types.ts";
import { failureOf } from "#lib/server/communication/form.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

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
}) => {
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
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies NoticesPageRead;
  }

  return {
    kind: "ready",
    value: {
      filters: { category, from, search, to, view },
      items: result.value.items,
      unreadCount: result.value.unreadCount,
    },
  } satisfies NoticesPageRead;
};

const decodeNoticeAction = async (formData: FormData) => {
  const noticeId = formData.get("noticeId");

  const raw = {
    noticeId:
      noticeId instanceof File || noticeId === null ? "" : noticeId.trim(),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(noticeActionSchema, { errors: "all" })(raw)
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
}) => {
  const decoded = await decodeNoticeAction(input.formData);

  if (!decoded.ok) {
    return failureOf(decoded.error, "read", {
      noticeId: "notification",
    }) satisfies NoticeActionOutcome<{ marked: NoticeReadSuccess }>;
  }

  const result = await runServerEffect(
    markStudentNoticeRead({
      actor: input.actor,
      noticeId: decoded.value.noticeId,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return failureOf(result.error, "read") satisfies NoticeActionOutcome<{
      marked: NoticeReadSuccess;
    }>;
  }

  const { changed, title } = result.value;

  const value: NoticeReadSuccess = {
    changed,
    noticeTitle: title,
    text: changed
      ? `Marked "${title}" as read. The related task stays pending.`
      : `"${title}" was already read. The related task stays pending.`,
    title: changed
      ? "Notification marked as read"
      : "Notification already read",
  };

  return { ok: true, value: { marked: value } } satisfies NoticeActionOutcome<{
    marked: NoticeReadSuccess;
  }>;
};

export const markAllNoticesReadFromForm = async (input: { actor: Actor }) => {
  const result = await runServerEffect(
    markStudentNoticesRead({
      actor: input.actor,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return failureOf(result.error, "mark-all") satisfies NoticeActionOutcome<{
      bulk: NoticeBulkSuccess;
    }>;
  }

  const { count } = result.value;

  const value: NoticeBulkSuccess = {
    count,
    text:
      count === 0
        ? "No unread notifications to mark. Related tasks stay pending."
        : `Marked ${count} notification${count === 1 ? "" : "s"} as read. Related tasks stay pending.`,
    title:
      count === 0 ? "No unread notifications" : "Unread notifications cleared",
  };

  return { ok: true, value: { bulk: value } } satisfies NoticeActionOutcome<{
    bulk: NoticeBulkSuccess;
  }>;
};

const noticeOpenText = (input: {
  changed: boolean;
  href: string | null;
  title: string;
}) => {
  if (input.href === null) {
    if (input.changed) {
      return `This record is not available in the portal. Marked "${input.title}" as read. The related task stays pending.`;
    }

    return `This record is not available in the portal. "${input.title}" was already read. The related task stays pending.`;
  }

  if (input.changed) {
    return `Marked "${input.title}" as read. The related task stays pending.`;
  }

  return `"${input.title}" was already read. The related task stays pending.`;
};

export const openNoticeFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const decoded = await decodeNoticeAction(input.formData);

  if (!decoded.ok) {
    return failureOf(decoded.error, "open", {
      noticeId: "notification",
    }) satisfies NoticeActionOutcome<{ opened: NoticeOpenSuccess }>;
  }

  const result = await runServerEffect(
    openStudentNotice({
      actor: input.actor,
      noticeId: decoded.value.noticeId,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return failureOf(result.error, "open") satisfies NoticeActionOutcome<{
      opened: NoticeOpenSuccess;
    }>;
  }

  const { changed, href, title } = result.value;

  const value: NoticeOpenSuccess = {
    changed,
    href,
    noticeTitle: title,
    text: noticeOpenText({ changed, href, title }),
    title: changed ? "Notification opened" : "Notification already read",
  };

  return { ok: true, value: { opened: value } } satisfies NoticeActionOutcome<{
    opened: NoticeOpenSuccess;
  }>;
};
