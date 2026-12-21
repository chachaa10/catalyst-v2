import {
  listPermissionMatrix,
  permissionActions,
  permissionResources,
  roles,
} from "@catalyst-v2/core/identity";
import type { PermissionGrantRow } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";

import { formatStatus } from "#lib/admin/format.ts";
import {
  allOf,
  failWith,
  paramOf,
  readOf,
  textOf,
} from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import type { ServerEffectResult } from "#lib/server/effect-result.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import {
  buildPermissionRows,
  savePermissionGroupRows,
} from "#lib/server/ojt/admin-extract.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const groups = permissionResources.map((resource) => ({
  label: formatStatus(resource),
  value: resource,
}));

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const requested = paramOf(url, "group");

  const group =
    permissionResources.find((resource) => resource === requested) ??
    permissionResources[0];

  const result = await runServerEffect(listPermissionMatrix({ actor }));

  const filtered: ServerEffectResult<PermissionGrantRow[]> = result.ok
    ? { ok: true, value: result.value.filter((row) => row.resource === group) }
    : result;

  return {
    actions: permissionActions,
    group,
    groups,
    matrix: readOf(filtered),
    roles,
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const group = permissionResources.find(
      (resource) => resource === textOf(formData, "group")
    );

    if (group === undefined) {
      return fail(400, { error: "Choose a permission group." });
    }

    const groupKeys = roles.flatMap((role) =>
      permissionActions.map((action) => `${role}:${group}:${action}`)
    );

    const built = buildPermissionRows(groupKeys, allOf(formData, "cell"));

    if (!built.ok) {
      return fail(400, { error: built.message });
    }

    const saved = await savePermissionGroupRows(actor, built.rows);

    if (!saved.ok) {
      return failWith(saved.error);
    }

    setFlash(
      cookies,
      `Permissions saved for the ${group} group. The matrix now uses the saved permissions.`,
      { title: "Permissions saved" }
    );

    return redirect(307, `/admin/permissions?group=${group}`);
  },
} satisfies Actions;
