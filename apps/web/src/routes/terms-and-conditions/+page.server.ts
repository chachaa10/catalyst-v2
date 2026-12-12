import { acceptTerms, getActor, getTermsStatus } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";

import { settle } from "#lib/settle.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";
import { runtime } from "#lib/server/runtime.server.ts";

export const load: ServerLoad = async ({ locals }) => {
	const { session } = locals;

	if (!session) {
		return { pendingVersion: null, signedIn: false };
	}

	const status = await settle(async () => await runtime.runPromise(getTermsStatus(session.user.id)));

	return {
		pendingVersion: status.ok ? (status.value.pending?.version ?? null) : null,
		signedIn: true,
	};
};

export const actions = {
	default: async ({ locals, request }) => {
		const { session } = locals;

		if (!session) {
			return fail(401, { error: "Sign in again to accept the Terms." });
		}

		const formData = await request.formData();

		if (formData.get("agree") !== "on") {
			return fail(400, { error: "Tick the box to accept the Terms and continue." });
		}

		const status = await settle(async () => await runtime.runPromise(getTermsStatus(session.user.id)));
		const version = status.ok ? status.value.pending?.version : undefined;

		if (!status.ok || version === undefined) {
			return fail(400, { error: "There is no pending Terms version to accept." });
		}

		const accepted = await settle(async () =>
			await runtime.runPromise(acceptTerms({ userId: session.user.id, version })),
		);

		if (!accepted.ok) {
			return fail(409, { error: "The Terms changed. Read the current Terms and try again." });
		}

		const actor = await settle(async () => await runtime.runPromise(getActor({ userId: session.user.id })));

		if (!actor.ok || actor.value === null) {
			return redirect(307, "/login");
		}

		return redirect(307, roleHomeFor(actor.value.role));
	},
} satisfies Actions;
