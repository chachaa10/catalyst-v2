import {
  listPermissionMatrix,
  permissionActions,
  permissionResources,
  roles,
  savePermissionMatrix,
} from "@catalyst-v2/core/identity";
import { error, fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";
import { matrixFormSchema } from "./schema.js";

const cellKey = (role: string, resource: string, action: string) =>
  `${role}:${resource}:${action}`;

const lockoutText = feedback.saveMatrix.failure;

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  const result = await runServerEffect(listPermissionMatrix({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  const can = await loadCan(actor);
  const allowed = new Set(
    result.value
      .filter((cell) => cell.allowed)
      .map((cell) => cellKey(cell.role, cell.resource, cell.action))
  );
  const shown = new Map(
    result.value.map((cell) => [
      `${cell.resource}:${cell.action}:${cell.role}`,
      cell.allowed,
    ])
  );

  return {
    canUpdate: can("permission", "update"),
    form: await superValidate({ cells: [...allowed] }, zod4(matrixFormSchema)),
    roles: [...roles],
    rows: permissionResources.flatMap((resource) =>
      permissionActions.map((action) => ({
        action,
        cells: roles.map((role) => ({
          allowed: shown.get(`${resource}:${action}:${role}`) ?? false,
          value: cellKey(role, resource, action),
        })),
        key: `${resource}:${action}`,
        resource,
      }))
    ),
  };
};

export const actions: Actions = {
  default: async ({ request }) => {
    const form = await superValidate(request, zod4(matrixFormSchema));
    if (!form.valid) {
      return fail(400, { form });
    }
    const { actor } = await requireAdmin(request.headers);
    const allowed = new Set(form.data.cells);
    const rows = roles.flatMap((role) =>
      permissionResources.flatMap((resource) =>
        permissionActions.map((action) => ({
          action,
          allowed: allowed.has(cellKey(role, resource, action)),
          resource,
          role,
        }))
      )
    );

    const result = await runServerEffect(savePermissionMatrix({ actor, rows }));
    if (!result.ok) {
      const reason = appErrorMessage(result.error);
      return message(form, reason.includes("lock out") ? lockoutText : reason, {
        status: appErrorStatus(result.error) as ErrorStatus,
      });
    }
    return { form, saved: true };
  },
};
