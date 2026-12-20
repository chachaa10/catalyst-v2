import type { Actor } from "@catalyst-v2/core/identity";
import {
  listStudentAnnouncements,
  markStudentAnnouncementRead,
  readStudentAnnouncement,
} from "@catalyst-v2/core/placements";

import type { AnnouncementItemView } from "#lib/features/student/announcements/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { AnnouncementListQuery } from "./query.server.ts";

export interface AnnouncementCounts {
  active: number;
  archived: number;
}

export type AnnouncementListLoadResult =
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      value: {
        counts: AnnouncementCounts;
        items: AnnouncementItemView[];
      };
    };

export type AnnouncementDetailLoadResult =
  | { kind: "error"; message: string }
  | { kind: "not_found" }
  | { kind: "ready"; value: AnnouncementItemView };

export const loadAnnouncementsList = async (
  actor: Actor,
  query: AnnouncementListQuery
) => {
  const result = await runServerEffect(
    listStudentAnnouncements({
      actor,
      audience: query.audience,
      query: query.q,
      view: query.view,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    return {
      kind: "error",
      message: failure.message,
    } satisfies AnnouncementListLoadResult;
  }

  return {
    kind: "ready",
    value: {
      counts: result.value.counts,
      items:
        query.view === "archive" ? result.value.archived : result.value.active,
    },
  } satisfies AnnouncementListLoadResult;
};

export const loadAnnouncementDetail = async (
  actor: Actor,
  slug: string,
  markRead: boolean
) => {
  const result = await runServerEffect(
    markRead
      ? markStudentAnnouncementRead({ actor, slug })
      : readStudentAnnouncement({ actor, slug })
  );

  if (result.ok) {
    return {
      kind: "ready",
      value: result.value,
    } satisfies AnnouncementDetailLoadResult;
  }

  const failure = diagnose(result.error);

  if (failure.code === "NOT_FOUND") {
    return { kind: "not_found" } satisfies AnnouncementDetailLoadResult;
  }

  return {
    kind: "error",
    message: failure.message,
  } satisfies AnnouncementDetailLoadResult;
};
