import {
  requestOfferExtension,
  requestOfferExtensionSchema,
  respondOfferSchema,
  respondToOffer,
} from "@catalyst-v2/core/applications";
import { fail, redirect } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

const labels = {
  acknowledged: "acknowledgment",
  alternateBranchAcknowledged: "alternate location consent",
  offerId: "offer",
  reason: "reason",
  requestedUntil: "requested deadline",
} as const;

const formText = (formData: FormData, key: string, fallback = "") => {
  const value = formData.get(key);

  return value instanceof File || value === null ? fallback : value;
};

const pluralCount = (count: number, singular: string) =>
  `${count} ${count === 1 ? singular : `${singular}s`}`;

const manilaDeadlineTextFor = (value: string) => {
  const trimmed = value.trim();

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(trimmed)) {
    return `${trimmed}:00+08:00`;
  }

  return trimmed;
};

type ActionInput = Pick<
  RequestEvent,
  "cookies" | "locals" | "params" | "request"
>;

const decodeWith = async <A, E>(schema: Schema.Codec<A, E>, candidate: E) => {
  const result = await runServerEffect(
    Schema.decodeEffect(schema, { errors: "all" })(candidate)
  );

  if (!result.ok) {
    const failure = diagnose(result.error, labels);

    return {
      ok: false as const,
      response: fail(failure.status ?? 400, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
        values: candidate,
      }),
    };
  }

  return { ok: true as const, value: result.value };
};

const failureResponse = <Values>(cause: unknown, values: Values) => {
  const failure = diagnose(cause, labels);

  return fail(failure.status ?? 400, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    values,
  });
};

export const acceptOfferAction = async ({
  cookies,
  locals,
  params,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const offerId = params.offer ?? "";
  const acknowledged = formText(formData, "acknowledged") === "true";

  const alternateBranchAcknowledged =
    formText(formData, "alternateBranchAcknowledged") === "true";

  const values = { acknowledged, offerId, response: "accept" as const };

  if (!acknowledged) {
    const message =
      "Confirm that you understand the effects on your other applications, offers and external requests.";

    return fail(400, {
      error: message,
      fieldErrors: { acknowledged: message },
      values,
    });
  }

  const decodedCandidate = alternateBranchAcknowledged
    ? {
        acknowledged: true as const,
        alternateBranchAcknowledged: true as const,
        offerId,
        response: "accept" as const,
      }
    : {
        acknowledged: true as const,
        offerId,
        response: "accept" as const,
      };

  const decoded = await decodeWith(respondOfferSchema, decodedCandidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    respondToOffer({
      acknowledged: true,
      actor,
      alternateBranchAcknowledged:
        decoded.value.alternateBranchAcknowledged === true,
      offerId: decoded.value.offerId,
      response: "accept",
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, values);
  }

  const { confirmation } = result.value;

  if (confirmation === null) {
    return fail(500, {
      error: "The placement confirmation is missing. Try again.",
      values,
    });
  }

  const { counts } = confirmation;

  setStudentFlash(
    cookies,
    `Placement confirmed. Closed ${pluralCount(counts.competingApplicationsClosed, "application")}, withdrew ${pluralCount(counts.competingOffersWithdrawn, "offer")}, closed ${pluralCount(counts.externalRequestsClosed, "external request")}.`,
    {
      link: {
        href: `/student/applications/${confirmation.applicationId}`,
        label: "View application",
      },
      title: "Placement confirmed",
      tone: "success",
    }
  );

  return redirect(303, `/student/applications/${confirmation.applicationId}`);
};

export const declineOfferAction = async ({
  cookies,
  locals,
  params,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const offerId = params.offer ?? "";

  const candidate = {
    offerId,
    reason: formText(formData, "reason"),
    response: "decline" as const,
  };

  const decoded = await decodeWith(respondOfferSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    respondToOffer({
      actor,
      offerId: decoded.value.offerId,
      reason: decoded.value.reason ?? null,
      response: "decline",
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    "Offer declined. The application stays available for another offer.",
    {
      link: {
        href: `/student/applications/${result.value.application.applicationId}`,
        label: "View application",
      },
      title: "Offer declined",
      tone: "success",
    }
  );

  return redirect(
    303,
    `/student/applications/${result.value.application.applicationId}`
  );
};

export const requestOfferExtensionAction = async ({
  cookies,
  locals,
  params,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const offerId = params.offer ?? "";
  const requestedUntilValue = formText(formData, "requestedUntil");

  const candidate = {
    offerId,
    reason: formText(formData, "reason"),
    requestedUntil: manilaDeadlineTextFor(requestedUntilValue),
  };

  const decoded = await decodeWith(requestOfferExtensionSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    requestOfferExtension({
      actor,
      offerId: decoded.value.offerId,
      reason: decoded.value.reason ?? null,
      requestedUntil: decoded.value.requestedUntil,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `Extension requested until ${decoded.value.requestedUntil}. The current deadline stays in force until the employer approves the request before it expires.`,
    {
      link: {
        href: `/student/offers/${decoded.value.offerId}`,
        label: "View offer",
      },
      title: "Extension requested",
      tone: "success",
    }
  );

  return redirect(303, `/student/offers/${decoded.value.offerId}`);
};
