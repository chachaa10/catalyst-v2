import { inviteStaff, inviteStaffSchema } from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Action, Actions, PageServerLoad } from "./$types";
import { invitationLink, sendInvitationEmail } from "./mail.server.js";

export const load: PageServerLoad = () => ({
  values: { email: "", name: "", role: "adviser" },
});

const invite: Action = async ({ request }) => {
  const values = Object.fromEntries(await request.formData());
  const parsed = inviteStaffSchema.safeParse(values);

  if (!parsed.success) {
    return fail(400, {
      error: "Check the invitation details.",
      errors: z.flattenError(parsed.error).fieldErrors,
      values,
    });
  }

  const { actor } = await requireAdmin(request.headers);

  const result = await runServerEffect(
    inviteStaff({
      actor,
      email: parsed.data.email,
      name: parsed.data.name,
      role: parsed.data.role,
    })
  );

  if (!result.ok) {
    return fail(appErrorStatus(result.error), {
      error: fill(feedback.sendInvitation.failure, {
        reason: appErrorMessage(result.error),
      }),
      values,
    });
  }

  const sent = await sendInvitationEmail({
    email: result.value.email,
    link: invitationLink(result.value.token),
    name: result.value.name,
    role: result.value.role,
  });

  if (!sent) {
    return fail(502, {
      error: fill(feedback.sendInvitation.failure, {
        reason: "The email did not send. [Retry]",
      }),
      values,
    });
  }

  return {
    email: result.value.email,
    success: fill(feedback.sendInvitation.success, {
      email: result.value.email,
    }),
    values: { email: "", name: "", role: "adviser" },
  };
};

export const actions: Actions = {
  default: invite,
  invite,
};
