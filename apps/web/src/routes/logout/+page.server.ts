import { redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";

import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

export const load: ServerLoad = () => {
	redirect(307, "/login");
};

export const actions = {
	default: async ({ request }) => {
		await settle(async () => await auth.api.signOut({ headers: request.headers }));

		return redirect(307, "/login");
	},
} satisfies Actions;
