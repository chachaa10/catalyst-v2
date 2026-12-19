import type { Actor } from "@catalyst-v2/core/identity";
import { concernFormSchema, createConcern, readConcernDetail } from '@catalyst-v2/core/requests';
import type { ConcernDetail } from '@catalyst-v2/core/requests';
import { Schema } from "effect";

import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import { formBoolean, formText, requestFailure } from './requests/form.server.ts';
import type { RequestWriteOutcome } from './requests/form.server.ts';

export type ConcernDetailReadResult =
	| { kind: "error"; message: string }
	| { kind: "notFound" }
	| { kind: "ready"; value: ConcernDetail };

export interface ConcernCreatedData {
	companyName: string;
	slug: string;
	subject: string;
}

const concernLabels = {
	acknowledgment: "confirmation",
	companyId: "company",
	details: "details",
	subject: "subject",
};

export const readConcernDetailPage = async (input: {
	actor: Actor;
	slug: string;
}): Promise<ConcernDetailReadResult> => {
	const result = await runServerEffect(
		readConcernDetail({ actor: input.actor, slug: input.slug })
	);

	if (!result.ok) {
		const failure = diagnose(result.error);

		if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
			return { kind: "notFound" };
		}

		return { kind: "error", message: failure.message };
	}

	return { kind: "ready", value: result.value };
};

export const createConcernFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<RequestWriteOutcome<ConcernCreatedData>> => {
	const raw = {
		acknowledgment: formBoolean(input.formData, "acknowledgment"),
		companyId: formText(input.formData, "companyId"),
		details: formText(input.formData, "details"),
		subject: formText(input.formData, "subject"),
	};

	const values: Record<string, string | boolean> = { ...raw };

	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(concernFormSchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return requestFailure(decoded.error, "concern", concernLabels, values);
	}

	const result = await runServerEffect(
		createConcern({ actor: input.actor, draft: decoded.value })
	);

	if (!result.ok) {
		return requestFailure(result.error, "concern", concernLabels, values);
	}

	return { ok: true, value: result.value };
};
