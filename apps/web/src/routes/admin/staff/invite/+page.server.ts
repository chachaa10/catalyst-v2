import { inviteStaff, inviteStaffSchema } from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";
import { invitationLink, sendInvitationEmail } from "./mail.server.js";

export const load: PageServerLoad = async () => ({
  form: await superValidate(
    { email: "", name: "", role: "adviser" },
    zod4(inviteStaffSchema),
    { errors: false }
  ),
});

export const actions: Actions = {
  default: async ({ request }) => {
    const form = await superValidate(request, zod4(inviteStaffSchema));
    if (!form.valid) {
      return fail(400, { form });
    }

    const { actor } = await requireAdmin(request.headers);
    const result = await runServerEffect(
      inviteStaff({
        actor,
        email: form.data.email,
        name: form.data.name,
        role: form.data.role,
      })
    );
    if (!result.ok) {
      return message(
        form,
        fill(feedback.sendInvitation.failure, {
          reason: appErrorMessage(result.error),
        }),
        { status: appErrorStatus(result.error) as ErrorStatus }
      );
    }

    const sent = await sendInvitationEmail({
      email: result.value.email,
      link: invitationLink(result.value.token),
      name: result.value.name,
      role: result.value.role,
    });
    if (!sent) {
      return message(
        form,
        fill(feedback.sendInvitation.failure, {
          reason: "The email did not send. [Retry]",
        }),
        { status: 502 }
      );
    }

    return { email: result.value.email, form };
  },
};
