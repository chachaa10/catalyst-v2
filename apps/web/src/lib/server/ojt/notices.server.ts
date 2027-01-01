import type { Actor } from "@catalyst-v2/core/identity";
import {
  listOwnNotices,
  markNoticesRead,
  readNoticeCounts,
} from "@catalyst-v2/core/notifications";
import type { NotificationRow } from "@catalyst-v2/core/notifications";

import { runOjt } from "./result.server.js";
import type { ActorInput } from "./result.server.js";

const toNoticeView = (row: NotificationRow) => ({
  createdAt: row.createdAt,
  id: row.id,
  readAt: row.readAt,
  relatedId: row.relatedId,
  relatedType: row.relatedType,
  status: row.status,
  subject: row.subject,
  template: row.template,
});

export const listOwnNoticesFor = async (input: {
  actor: Actor;
  limit: number;
}) =>
  await runOjt(listOwnNotices({ actor: input.actor, limit: input.limit })).then(
    (result) =>
      result.ok ? { ok: true, value: result.value.map(toNoticeView) } : result
  );

export const readOwnNoticeCounts = async (input: ActorInput) =>
  await runOjt(readNoticeCounts({ actor: input.actor }));

export const markOwnNoticesRead = async (input: ActorInput) =>
  await runOjt(markNoticesRead({ actor: input.actor, now: new Date() })).then(
    (result) =>
      result.ok ? { ok: true, value: { marked: result.value } } : result
  );
