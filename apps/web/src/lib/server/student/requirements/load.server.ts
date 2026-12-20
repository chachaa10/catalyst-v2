import {
	listStudentRequirements,
	readStudentRequirement,
} from "@catalyst-v2/core/requirements";
import type { Actor } from "@catalyst-v2/core/identity";

import type {
	RequirementDetailView,
	RequirementsListView,
} from "#lib/features/student/requirements/types.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

export type RequirementsListLoadResult =
	| { kind: "error"; message: string }
	| { kind: "ready"; value: RequirementsListView };

export type RequirementDetailLoadResult =
	| { kind: "error"; message: string }
	| { kind: "not_found" }
	| { kind: "ready"; value: RequirementDetailView };

export const loadRequirementsList = async (
	actor: Actor
): Promise<RequirementsListLoadResult> => {
	const result = await runServerEffect(listStudentRequirements({ actor }));

	if (result.ok) {
		return { kind: "ready", value: result.value };
	}

	return { kind: "error", message: diagnose(result.error).message };
};

export const loadRequirementDetail = async (
	actor: Actor,
	requirementSlug: string
): Promise<RequirementDetailLoadResult> => {
	const result = await runServerEffect(
		readStudentRequirement({ actor, requirementSlug })
	);

	if (result.ok) {
		return { kind: "ready", value: result.value };
	}

	const failure = diagnose(result.error);

	if (failure.code === "NOT_FOUND") {
		return { kind: "not_found" };
	}

	return { kind: "error", message: failure.message };
};
