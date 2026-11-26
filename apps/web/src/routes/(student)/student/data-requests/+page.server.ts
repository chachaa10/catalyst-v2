import {
  listOwnDataRequests,
  submitDataRequest,
} from "@catalyst-v2/core/reporting";
import { fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  ojtFailureStatus,
  requireOjt,
  runOjt,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { dataRequestSchema } from "./schema.js";

/**
 * The student reads the own data requests. This uses the reporting module
 * that already exists, so the screen works before the OJT lanes are wired.
 */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const requests = requireOjt(
    await runOjt(listOwnDataRequests({ actor, now: new Date() }))
  );

  return {
    form: await superValidate(zod4(dataRequestSchema), { errors: false }),
    requests,
  };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const form = await superValidate(request, zod4(dataRequestSchema));

    if (!form.valid) {
      return fail(400, { form });
    }

    const result = await runOjt(
      submitDataRequest({
        actor,
        details: form.data.details,
        now: new Date(),
        type: form.data.type,
      })
    );

    if (!result.ok) {
      return message(form, result.failure.message, {
        status: ojtFailureStatus(result.failure) as ErrorStatus,
      });
    }

    return {
      form,
      notice:
        "The school received the request. The decision shows in this list.",
    };
  },
} satisfies Actions;
