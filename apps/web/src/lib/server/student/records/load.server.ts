import type { Actor } from "@catalyst-v2/core/identity";
import {
	readStudentOjtRecordDetail,
	readStudentOjtRecords,
} from "@catalyst-v2/core/ojt-records";

import type {
	OjtRecordsDetailView,
	OjtRecordsListView,
} from "#lib/features/student/records/types.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

export type OjtRecordsListLoadResult =
	| { kind: "error"; message: string }
	| { kind: "ready"; value: OjtRecordsListView };

export type OjtRecordsDetailLoadResult =
	| { kind: "error"; message: string }
	| { kind: "not_found" }
	| { kind: "ready"; value: OjtRecordsDetailView };

export const loadOjtRecordsList = async (
	actor: Actor
): Promise<OjtRecordsListLoadResult> => {
	const result = await runServerEffect(readStudentOjtRecords({ actor }));

	if (result.ok) {
		return { kind: "ready", value: result.value };
	}

	return { kind: "error", message: diagnose(result.error).message };
};

export const loadOjtRecordsDetail = async (
	actor: Actor,
	placementSlug: string
): Promise<OjtRecordsDetailLoadResult> => {
	const result = await runServerEffect(
		readStudentOjtRecordDetail({ actor, placementSlug })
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
