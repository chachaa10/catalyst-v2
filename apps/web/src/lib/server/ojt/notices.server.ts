import type { Actor } from "@catalyst-v2/core/identity";
import {
  listOwnNotices,
  markNoticesRead,
  readNoticeCounts,
} from "@catalyst-v2/core/notifications";

import type { NoticeView } from "#lib/ojt/views.js";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult } from "./result.server.js";

/**
 * The in-app notices of one account.
 *
 * The row holds the rendered subject, the template name, the related record
 * type and id, and the read time. It holds no email body, no file, and no
 * reason text from another record.
 */

const toNoticeView = (row: {
  createdAt: string;
  id: string;
  readAt: string | null;
  relatedId: string | null;
  relatedType: string | null;
  status: "queued" | "sent" | "failed";
  subject: string;
  template: string;
}): NoticeView => ({
  createdAt: row.createdAt,
  id: row.id,
  readAt: row.readAt,
  relatedId: row.relatedId,
  relatedType: row.relatedType,
  status: row.status,
  subject: row.subject,
  template: row.template,
});

/** core: notifications.listOwnNotices({ actor, limit }) */
export const listOwnNoticesFor = (input: {
  actor: Actor;
  limit: number;
}): Promise<OjtResult<NoticeView[]>> =>
  runOjt(listOwnNotices({ actor: input.actor, limit: input.limit })).then(
    (result) =>
      result.ok ? { ok: true, value: result.value.map(toNoticeView) } : result
  );

/** core: notifications.readNoticeCounts({ actor }) */
export const readOwnNoticeCounts = (
  input: ActorInput
): Promise<OjtResult<{ failed: number; unread: number }>> =>
  runOjt(readNoticeCounts({ actor: input.actor }));

/** core: notifications.markNoticesRead({ actor, now }) */
export const markOwnNoticesRead = (
  input: ActorInput
): Promise<OjtResult<{ marked: number }>> =>
  runOjt(markNoticesRead({ actor: input.actor, now: new Date() })).then(
    (result) =>
      result.ok ? { ok: true, value: { marked: result.value } } : result
  );
