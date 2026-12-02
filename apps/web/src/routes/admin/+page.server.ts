import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";
import {
  readAdminHomeView,
  requestAdminActor,
  resendFailedNotice,
  runDailyJobs,
} from "./home.server.js";
import { resendNoticeSchema } from "./schema.js";

/**
 * The root layout already resolved the session and the actor. The admin
 * layout checked the role. Reuse that actor here instead of reading both
 * again for this page.
 */
export const load = (async ({ parent, url }) => {
  const layout = await parent();
  const { actor } = layout;
  if (!actor) {
    error(401, "Unauthorized");
  }
  const view = await readAdminHomeView(actor);
  const can = loadCan(actor);
  return {
    ...view,
    canResend: can("account", "update"),
    // The failed notice card links back here with the filter in the URL.
    noticeFilter: url.searchParams.get("notice") === "failed" ? "failed" : "",
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

type NoticeTone = "error" | "success";

interface Notice {
  text: string;
  tone: NoticeTone;
}

export const actions = {
  /**
   * The daily sweep. An outside scheduler may call this action with an Admin
   * session. Nothing runs on a timer inside the app.
   */
  runJobs: async ({ locals }) => {
    const actor = await requestAdminActor(locals);
    await requireHomeWrite(actor);
    const result = await runDailyJobs(actor);
    if (result.status !== 200) {
      return fail(result.status, {
        announce: result.announce,
        notice: result.notice satisfies Notice,
      });
    }
    return {
      announce: result.announce,
      notice: result.notice satisfies Notice,
    };
  },
  resend: async ({ locals, request }) => {
    const actor = await requestAdminActor(locals);
    await requireHomeWrite(actor);
    const parsed = resendNoticeSchema.safeParse(
      Object.fromEntries(await request.formData())
    );
    if (!parsed.success) {
      return fail(400, {
        announce: "",
        error: fill(feedback.resendFailedNotice.failure, {
          reason: "Choose a failed notice.",
        }),
        notice: null,
        errors: z.flattenError(parsed.error).fieldErrors,
      });
    }
    const result = await resendFailedNotice(actor, parsed.data.noticeId);
    if (result.status !== 200) {
      return fail(result.status, {
        announce: result.announce,
        notice: result.notice satisfies Notice,
      });
    }
    return {
      announce: result.announce,
      notice: result.notice satisfies Notice,
    };
  },
} satisfies Actions;

/** The two Home actions share one permission check on the actor. */
const requireHomeWrite = (
  actor: Parameters<typeof requirePermission>[0]["actor"]
) =>
  requirePermission({
    action: "update",
    actor,
    resource: "account",
    targetId: actor.userId,
    targetType: "user",
  });
