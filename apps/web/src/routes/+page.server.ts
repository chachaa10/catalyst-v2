import { getActor } from "@catalyst-v2/core/identity";
import { redirect } from "@sveltejs/kit";
import type { ServerLoad } from "@sveltejs/kit";

import { settle } from "#lib/settle.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";
import { runtime } from "#lib/server/runtime.server.ts";

export const load: ServerLoad = async ({ locals }) => {
	const { session } = locals;

	if (!session) {
		redirect(307, "/login");
	}

	const loaded = await settle(async () => await runtime.runPromise(getActor({ userId: session.user.id })));

	if (!loaded.ok || loaded.value === null) {
		redirect(307, "/login");
	}

	redirect(307, roleHomeFor(loaded.value.role));
};
