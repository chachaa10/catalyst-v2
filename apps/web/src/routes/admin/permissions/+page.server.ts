import {
  listPermissions,
  permissionCatalog,
  savePermissions,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";
import { grantsSchema } from "./schema.js";

const roles = ["STUDENT", "EMPLOYER", "AUDITOR", "ADVISER", "ADMIN"] as const;

const resourceLabels: Record<string, string> = {
  catalog: "Catalog",
  permissions: "Permissions",
  "section-courses": "Section courses",
  sections: "Sections",
  terms: "Terms",
};

const actionLabels: Record<string, string> = {
  read: "Read",
  write: "Write",
};

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const result = await runServerEffect(listPermissions({ actor }));
  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }
  const grants = result.value;
  const allowedKeys = grants
    .filter((grant) => grant.allowed)
    .map((grant) => `${grant.role}:${grant.resource}:${grant.action}`);
  return {
    actions: permissionCatalog.actions.map((action) => ({
      label: actionLabels[action] ?? action,
      value: action,
    })),
    actor,
    allowedKeys,
    grantsForm: await superValidate(
      { grants: allowedKeys },
      zod4(grantsSchema)
    ),
    resources: permissionCatalog.resources.map((resource) => ({
      label: resourceLabels[resource] ?? resource,
      value: resource,
    })),
    roles: [...roles],
    user,
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const grantsForm = await superValidate(request, zod4(grantsSchema));
    if (!grantsForm.valid) {
      return fail(400, { grantsForm });
    }
    const allowed = new Set(grantsForm.data.grants);
    const grants = roles.flatMap((role) =>
      permissionCatalog.resources.flatMap((resource) =>
        permissionCatalog.actions.map((action) => ({
          action,
          allowed: allowed.has(`${role}:${resource}:${action}`),
          resource,
          role,
        }))
      )
    );

    const result = await runServerEffect(savePermissions({ actor, grants }));
    if (!result.ok) {
      return message(grantsForm, appErrorMessage(result.error), {
        status: appErrorStatus(result.error) as ErrorStatus,
      });
    }
    return { grantsForm, success: true };
  },
} satisfies Actions;
