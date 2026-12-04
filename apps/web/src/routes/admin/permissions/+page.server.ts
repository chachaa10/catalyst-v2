import {
  permissionActions,
  permissionResources,
  roles,
  savePermissionGroup,
} from "@catalyst-v2/core/identity";
import type { PermissionGrantRow } from "@catalyst-v2/core/identity";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";
import type { Group, MatrixFailure, MatrixSuccess } from "./groups.js";
import {
  buildGroupView,
  defaultGroup,
  groupOptions,
  keysForGroup,
  parseGroup,
} from "./groups.server.js";
import { loadMatrix, requireMatrixReader } from "./permissions.server.js";
import { matrixFormSchema } from "./schema.js";

const field = (data: FormData, name: string) => {
  const value = data.get(name);

  return value instanceof Blob ? "" : (value ?? "");
};

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string | undefined
): value is T => value !== undefined && values.some((item) => item === value);

const lockoutText = feedback.saveMatrix.failure;

const saveResultSchema = z.object({
  status: z.enum(["changed", "unchanged"]),
});

export const load: PageServerLoad = async ({ request, url }) => {
  const actor = await requireMatrixReader(request);
  const raw = url.searchParams.get("view");
  const group = parseGroup(raw);

  if (raw !== null && raw !== "" && group === null) {
    error(400, "Choose a known role or resource group.");
  }

  const selected = group ?? defaultGroup;
  const matrix = await loadMatrix(actor);
  const can = loadCan(actor);

  return {
    canUpdate: can("permission", "update"),
    groups: groupOptions,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    view: buildGroupView(matrix, selected),
  };
};

const failure = (group: string, message: string, values: string[]) =>
  ({
    error: message,
    group,
    status: "failure",
    values,
  }) satisfies MatrixFailure;

export const actions = {
  save: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    await requirePermission({
      action: "update",
      actor,
      resource: "permission",
      targetId: null,
      targetType: "permission",
    });
    const data = await request.formData();

    if (field(data, "assignment") !== actor.assignmentId) {
      error(403, "The active role changed. Reopen the permission matrix.");
    }

    const rawGroup = field(data, "group");
    const rawCells = data.getAll("cells").map(String);

    const parsed = matrixFormSchema.safeParse({
      cells: rawCells,
      group: rawGroup,
    });

    if (!parsed.success) {
      return fail(
        400,
        failure(rawGroup, "Choose a permission group.", rawCells)
      );
    }

    const group: Group | null = parseGroup(parsed.data.group);

    if (!group) {
      return fail(
        400,
        failure(parsed.data.group, "Choose a known permission group.", rawCells)
      );
    }

    const keys = new Set(keysForGroup(group));

    if (parsed.data.cells.some((key) => !keys.has(key))) {
      return fail(
        400,
        failure(
          parsed.data.group,
          "A submitted cell sits outside the selected group.",
          rawCells
        )
      );
    }

    const allowed = new Set(parsed.data.cells);
    const rows: PermissionGrantRow[] = [];

    for (const key of keys) {
      const [role, resource, action] = key.split(":");

      if (
        isOneOf(roles, role) &&
        isOneOf(permissionResources, resource) &&
        isOneOf(permissionActions, action)
      ) {
        rows.push({
          action,
          allowed: allowed.has(key),
          resource,
          role,
        });
      }
    }

    const result = await runServerEffect(savePermissionGroup({ actor, rows }));

    if (!result.ok) {
      const reason = appErrorMessage(result.error);

      const message = reason.toLowerCase().includes("lock out")
        ? lockoutText
        : reason;

      return fail(
        appErrorStatus(result.error),
        failure(parsed.data.group, message, parsed.data.cells)
      );
    }

    const saved: unknown = result.value;

    const { status } = saveResultSchema.parse(saved);

    return {
      allowed: [...allowed],
      group: parsed.data.group,
      status,
    } satisfies MatrixSuccess;
  },
} satisfies Actions;
