import { error } from "@sveltejs/kit";

import { loadAnnouncementDetail } from "#lib/server/student/announcements/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
	const { actor } = await parent();
	const result = await loadAnnouncementDetail(actor, params.announcement);
	const retryHref = `/student/announcements/${encodeURIComponent(params.announcement)}`;

	if (result.kind === "not_found") {
		error(404, "Announcement not found.");
	}

	if (result.kind === "error") {
		return {
			result: { kind: "error" as const, message: result.message },
			retryHref,
		};
	}

	return { result, retryHref };
}) satisfies PageServerLoad;
