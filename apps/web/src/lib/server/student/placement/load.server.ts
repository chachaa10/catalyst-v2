import type { Actor } from "@catalyst-v2/core/identity";
import { readStudentPlacementDetail } from "@catalyst-v2/core/placements";

import type { PlacementDetailView } from "#lib/features/student/placement/types.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

export type PlacementLoadResult =
	| { kind: "empty" }
	| { kind: "error"; message: string }
	| { kind: "ready"; value: PlacementDetailView };

export const loadStudentPlacement = async (
	actor: Actor
): Promise<PlacementLoadResult> => {
	const result = await runServerEffect(readStudentPlacementDetail({ actor }));

	if (result.ok) {
		return result.value === null
			? { kind: "empty" }
			: { kind: "ready", value: result.value };
	}

	const failure = diagnose(result.error);

	if (failure.code === "NOT_FOUND") {
		return { kind: "empty" };
	}

	return { kind: "error", message: failure.message };
};
