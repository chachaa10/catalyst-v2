import {
	consentText,
	getStudentApplyContext,
	getStudentPublicKey,
	sharingAcknowledgmentText,
	type StudentApplyContext,
} from "@catalyst-v2/core/applications";
import { error } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

export type ApplyStep = 1 | 2 | 3;

export type ApplyPageData =
	| {
			kind: "error";
			message: string;
			postingSlug: string;
	  }
	| {
			copy: {
				consentText: string;
				sharingAcknowledgmentText: string;
			};
			context: StudentApplyContext;
			kind: "ready";
			ownerKey: string;
			postingSlug: string;
			step: ApplyStep;
	  };

const applyStepSchema = Schema.Literals(["2", "3"]);

const parseStep = (value: string | null): ApplyStep => {
	const decoded = Schema.decodeUnknownOption(applyStepSchema)(value ?? "");

	if (Option.isNone(decoded)) {
		return 1;
	}

	return decoded.value === "2" ? 2 : 3;
};

export const loadApplyPageData = async (
	locals: App.Locals,
	params: { posting: string },
	url: URL
): Promise<ApplyPageData> => {
	const actor = await requireStudent(locals);
	const postingSlug = params.posting;
	const result = await runServerEffect(
		getStudentApplyContext({ actor, postingId: postingSlug })
	);

	if (!result.ok) {
		const failure = diagnose(result.error);

		if (failure.code === "NOT_FOUND") {
			error(404, "Posting not found.");
		}

		return { kind: "error", message: failure.message, postingSlug };
	}

	const ownerKeyResult = await runServerEffect(
		getStudentPublicKey({ actor })
	);

	if (!ownerKeyResult.ok) {
		return {
			kind: "error",
			message: diagnose(ownerKeyResult.error).message,
			postingSlug,
		};
	}

	return {
		copy: { consentText, sharingAcknowledgmentText },
		context: result.value,
		kind: "ready",
		ownerKey: ownerKeyResult.value,
		postingSlug,
		step: parseStep(url.searchParams.get("step")),
	};
};
