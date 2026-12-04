import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { manilaDateToIso, manilaDateTimeToIso } from "#lib/ojt/manila.js";
import {
  getCompanyApplication,
  reviewCompanyApplication,
  scheduleInterview,
  ojtFailureStatus,
  sendOffer,
  withdrawCompanyOffer,
} from "#lib/server/ojt/marketplace.server.js";
import {
  employerActor,
  guardCompany,
  invalid,
  outcome,
  parseValues,
} from "@/routes/(employer)/employer/employer-action.server.js";
import { readApplication } from "@/routes/(employer)/employer/employer-reads.server.js";
import { employerScopeOf } from "@/routes/(employer)/employer/employer-scope.js";

import type { Actions, PageServerLoad } from "./$types";
import {
  interviewDraftSchema,
  offerDraftSchema,
  reviewDraftSchema,
  withdrawDraftSchema,
} from "./schemas.js";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    ...(await readApplication(actor, params.id)),
    scope: employerScopeOf(actor),
  };
}) satisfies PageServerLoad;

const failed = (message: string) => fail(400, { error: message });

const ojtFailureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const failureOf = (cause: unknown) => {
  const parsed = ojtFailureSchema.safeParse(cause);

  return parsed.success ? parsed.data : null;
};

const text = (body: FormData, name: string) => {
  const value = body.get(name);

  return value instanceof Blob ? "" : (value ?? "");
};

export const actions = {
  interview: async ({ locals, params, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);

    const values = {
      mode: text(body, "mode") || "onsite",
      notes: text(body, "notes"),
      scheduledAt: text(body, "scheduledAt"),
    };

    const parsed = parseValues(interviewDraftSchema, values);

    if (!parsed.ok) {
      return invalid(parsed.message, values, parsed.errors);
    }

    const scheduledAt = manilaDateTimeToIso(parsed.values.scheduledAt);

    if (scheduledAt === null) {
      return invalid("Pick the interview date and time.", values, {
        scheduledAt: ["Pick the interview date and time."],
      });
    }

    const notes = (parsed.values.notes ?? "").trim();

    const current = await getCompanyApplication({
      actor,
      applicationId: params.id,
    });

    if (
      current.ok &&
      current.value.interview?.scheduledAt === scheduledAt &&
      current.value.interview.mode === parsed.values.mode &&
      (current.value.interview.notes ?? "") === notes
    ) {
      return outcome(false, { message: "The interview is already on record." });
    }

    const result = await scheduleInterview({
      actor,
      applicationId: params.id,
      mode: parsed.values.mode,
      notes: notes.length > 0 ? notes : null,
      scheduledAt,
    });

    if (!result.ok) {
      return failed(result.failure.message);
    }

    return outcome(true, {
      data: result.value,
      message: "The interview is on record. The student sees the time.",
    });
  },
  offer: async ({ locals, params, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    const values = { responseDeadline: text(body, "responseDeadline") };

    const parsed = parseValues(offerDraftSchema, {
      applicationId: params.id,
      ...values,
    });

    if (!parsed.ok) {
      return invalid(parsed.message, values, parsed.errors);
    }

    const responseDeadline = manilaDateToIso(parsed.values.responseDeadline);

    if (responseDeadline === null) {
      return invalid("Pick the answer deadline.", values, {
        responseDeadline: ["Pick the answer deadline."],
      });
    }

    const current = await getCompanyApplication({
      actor,
      applicationId: params.id,
    });

    if (current.ok && current.value.offerStatus === "open") {
      return outcome(false, { message: "The answer is already on record." });
    }

    const result = await sendOffer({
      actor,
      applicationId: params.id,
      responseDeadline,
    });

    if ("failure" in result) {
      const failure = failureOf(result.failure);

      return failed(failure?.message ?? "The offer could not be sent.");
    }

    return outcome(true, {
      data: {
        applicationId: result.value.applicationId,
        offerDeadline: responseDeadline,
        offerId: result.value.offerId,
      },
      message:
        "The offer is open. Acceptance is not clearance to start. The adviser checks the folder.",
    });
  },
  review: async ({ locals, params, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    const values = { note: text(body, "note"), status: text(body, "status") };

    const parsed = parseValues(reviewDraftSchema, {
      applicationId: params.id,
      ...values,
    });

    if (!parsed.ok) {
      return invalid(parsed.message, values, parsed.errors);
    }

    const note = parsed.values.note?.trim() ?? "";

    const current = await getCompanyApplication({
      actor,
      applicationId: params.id,
    });

    if (
      current.ok &&
      current.value.status === parsed.values.status &&
      (current.value.nextStepNote ?? "") === note
    ) {
      return outcome(false, {
        message: "The application state is already saved.",
      });
    }

    const result = await reviewCompanyApplication({
      actor,
      applicationId: parsed.values.applicationId,
      note: note.length > 0 ? note : null,
      status: parsed.values.status,
    });

    if (!result.ok) {
      return failed(result.failure.message);
    }

    return outcome(true, {
      data: result.value,
      message: "The application state is saved. The student sees it.",
    });
  },
  withdrawOffer: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);

    const values = {
      offerId: text(body, "offerId"),
      reason: text(body, "reason"),
    };

    const parsed = parseValues(withdrawDraftSchema, values);

    if (!parsed.ok) {
      return invalid(parsed.message, values, parsed.errors);
    }

    const result = await withdrawCompanyOffer({
      actor,
      offerId: parsed.values.offerId,
      reason: parsed.values.reason,
    });

    if ("failure" in result) {
      const failure = failureOf(result.failure);

      if (!failure) {
        return failed("The offer could not be withdrawn.");
      }

      return fail(ojtFailureStatus(failure), { error: failure.message });
    }

    return outcome(true, {
      message:
        "The offer is withdrawn. The application returns to the shortlist.",
    });
  },
} satisfies Actions;
