import {
  listPermissions,
  permissionCatalog,
  savePermissions,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

const roles = ["STUDENT", "EMPLOYER", "AUDITOR", "ADVISER", "ADMIN"] as const;

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const grants = await runtime.runPromise(listPermissions({ actor }));
    return {
      actions: [...permissionCatalog.actions],
      actor,
      grants,
      resources: [...permissionCatalog.resources],
      roles: [...roles],
      user,
    };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const grants = roles.flatMap((role) =>
      permissionCatalog.resources.flatMap((resource) =>
        permissionCatalog.actions.map((action) => ({
          action,
          allowed: form.has(`grant:${role}:${resource}:${action}`),
          resource,
          role,
        }))
      )
    );

    try {
      await runtime.runPromise(savePermissions({ actor, grants }));
      return { saved: true };
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
      });
    }
  },
} satisfies Actions;
