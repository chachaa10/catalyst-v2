import type { Actor } from "@catalyst-v2/core/identity";
import {
  acknowledgeStudentAnnouncement,
  markStudentAnnouncementRead,
} from "@catalyst-v2/core/placements";

import type { AnnouncementItemView } from "#lib/features/student/announcements/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type AnnouncementAcknowledgeActionResult =
  | { ok: true; value: AnnouncementItemView }
  | { ok: false; status: number; error: string };

export const runAnnouncementAcknowledgeAction = async (
  actor: Actor,
  slug: string
) => {
  const result = await runServerEffect(
    acknowledgeStudentAnnouncement({ actor, slug })
  );

  if (result.ok) {
    return {
      ok: true,
      value: result.value,
    } satisfies AnnouncementAcknowledgeActionResult;
  }

  const failure = diagnose(result.error);

  return {
    ok: false,
    status: failure.status ?? 400,
    error: failure.message,
  } satisfies AnnouncementAcknowledgeActionResult;
};

export const runAnnouncementReadAction = async (actor: Actor, slug: string) => {
  const result = await runServerEffect(
    markStudentAnnouncementRead({ actor, slug })
  );

  if (result.ok) {
    return {
      ok: true,
      value: result.value,
    } satisfies AnnouncementAcknowledgeActionResult;
  }

  const failure = diagnose(result.error);

  return {
    ok: false,
    status: failure.status ?? 400,
    error: failure.message,
  } satisfies AnnouncementAcknowledgeActionResult;
};
