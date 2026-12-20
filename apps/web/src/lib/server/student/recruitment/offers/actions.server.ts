import {
	respondOfferSchema,
	respondToOffer,
} from "@catalyst-v2/core/applications";
import { fail, redirect, type RequestEvent } from "@sveltejs/kit";
import { Schema } from "effect";

import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

const labels = {
	acknowledged: "acknowledgment",
	offerId: "offer",
	reason: "reason",
} as const;

const formText = (formData: FormData, key: string, fallback = "") => {
	const value = formData.get(key);

	return typeof value === "string" ? value : fallback;
};

const pluralCount = (count: number, singular: string) =>
	`${count} ${count === 1 ? singular : `${singular}s`}`;

type ActionInput = Pick<RequestEvent, "cookies" | "locals" | "params" | "request">;

const decodeWith = async <A, E>(
	schema: Schema.Codec<A, E>,
	candidate: unknown
) => {
	const result = await runServerEffect(
		Schema.decodeUnknownEffect(schema, { errors: "all" })(candidate)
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

const failureResponse = (cause: unknown, values: unknown) => {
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
	const offerId = typeof params.offer === "string" ? params.offer : "";
	const acknowledged = formText(formData, "acknowledged") === "true";
	const candidate = {
		acknowledged,
		offerId,
		response: "accept" as const,
	};

	if (!acknowledged) {
		const message =
			"Confirm that you understand the effects on your other applications, offers and external requests.";

		return fail(400, {
			error: message,
			fieldErrors: { acknowledged: message },
			values: candidate,
		});
	}

	const decoded = await decodeWith(respondOfferSchema, candidate);

	if (!decoded.ok) {
		return decoded.response;
	}

	const result = await runServerEffect(
		respondToOffer({
			acknowledged: true,
			actor,
			offerId: decoded.value.offerId,
			response: "accept",
		})
	);

	if (!result.ok) {
		return failureResponse(result.error, candidate);
	}

	const confirmation = result.value.confirmation;

	if (confirmation === null) {
		return fail(500, {
			error: "The placement confirmation is missing. Try again.",
			values: candidate,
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
	redirect(303, `/student/applications/${confirmation.applicationId}`);
};

export const declineOfferAction = async ({
	cookies,
	locals,
	params,
	request,
}: ActionInput) => {
	const actor = await requireStudent(locals);
	const formData = await request.formData();
	const offerId = typeof params.offer === "string" ? params.offer : "";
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
	redirect(303, `/student/applications/${result.value.application.applicationId}`);
};
