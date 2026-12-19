import {
	getApplication,
	listApplications,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { readStudentSchedule } from "@catalyst-v2/core/placements";

import type {
	SchedulePageItem,
	SchedulePageView,
} from "#lib/features/student/placement/schedule-types.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

export type ScheduleLoadResult =
	| { kind: "error"; message: string }
	| { kind: "ready"; value: SchedulePageView };

const failureMessage = (error: unknown, fallback: string) => {
	const failure = diagnose(error);
	const message = failure.message.trim();

	return message.length > 0 ? message : fallback;
};

export const loadStudentSchedule = async (
	actor: Actor
): Promise<ScheduleLoadResult> => {
	const [scheduleResult, applicationsResult] = await Promise.all([
		runServerEffect(readStudentSchedule({ actor })),
		runServerEffect(listApplications({ actor, search: "" })),
	]);

	if (!scheduleResult.ok) {
		return {
			kind: "error",
			message: failureMessage(
				scheduleResult.error,
				"We could not load your schedule. Try again."
			),
		};
	}

	if (!applicationsResult.ok) {
		return {
			kind: "error",
			message: failureMessage(
				applicationsResult.error,
				"We could not load your applications. Try again."
			),
		};
	}

	const now = Date.now();
	const applicationItems: SchedulePageItem[] = [];

	for (const row of applicationsResult.value) {
		if (row.offerStatus === "open" && row.offerDeadline !== null) {
			const deadline = Date.parse(row.offerDeadline);

			if (!Number.isNaN(deadline) && deadline >= now) {
				const detail = await runServerEffect(
					getApplication({ actor, applicationId: row.applicationId })
				);

				if (!detail.ok) {
					return {
						kind: "error",
						message: failureMessage(
							detail.error,
							"We could not load your application. Try again."
						),
					};
				}

				const href =
					detail.value.offerId === null
						? `/student/applications/${row.applicationId}`
						: `/student/offers/${detail.value.offerId}`;

				applicationItems.push({
					allDay: false,
					at: row.offerDeadline,
					detail: row.postingTitle,
					href,
					id: `offer-${row.applicationId}`,
					kind: "offer_deadline",
					title: `Offer deadline for ${row.companyName}`,
				});
			}
		}

		if (row.nextStepAt !== null) {
			const stepAt = Date.parse(row.nextStepAt);
			const sameAsOffer =
				row.offerStatus === "open" && row.offerDeadline === row.nextStepAt;

			if (!Number.isNaN(stepAt) && stepAt >= now && !sameAsOffer) {
				applicationItems.push({
					allDay: false,
					at: row.nextStepAt,
					detail:
						row.nextStepNote === null || row.nextStepNote.trim().length === 0
							? row.postingTitle
							: `${row.postingTitle} · ${row.nextStepNote}`,
					href: `/student/applications/${row.applicationId}`,
					id: `next-step-${row.applicationId}`,
					kind: "next_step",
					title: `Next step for ${row.companyName}`,
				});
			}
		}
	}

	const items = [...scheduleResult.value.items, ...applicationItems].sort(
		(left, right) => {
			const diff = Date.parse(left.at) - Date.parse(right.at);

			return diff !== 0 ? diff : left.id.localeCompare(right.id);
		}
	);

	return {
		kind: "ready",
		value: {
			items,
			placement: scheduleResult.value.placement,
		},
	};
};
