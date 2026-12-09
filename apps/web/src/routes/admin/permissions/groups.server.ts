import {
  permissionActions,
  permissionResources,
  roles,
} from "@catalyst-v2/core/identity";
import type { PermissionGrantRow } from "@catalyst-v2/core/identity";

import type {
  Group,
  GroupOptionSet,
  GroupView,
  MatrixRow,
  PermissionCell,
} from "./groups.js";
import { cellKey, groupParam, title } from "./groups.js";

const roleValues = new Set<string>(roles);
const resourceValues = new Set<string>(permissionResources);

export const parseGroup = (raw: string | null | undefined) => {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }

  const [kind, value] = raw.split(":");

  if (
    kind === "role" &&
    value !== undefined &&
    value !== "" &&
    roleValues.has(value)
  ) {
    return { kind, value } satisfies Group;
  }

  if (
    kind === "resource" &&
    value !== undefined &&
    value !== "" &&
    resourceValues.has(value)
  ) {
    return { kind, value } satisfies Group;
  }

  return null;
};

export const defaultGroup: Group = { kind: "resource", value: "account" };

export const groupOptions: GroupOptionSet[] = [
  {
    label: "By resource",
    options: permissionResources.map((value) => ({
      label: title(value),
      value: groupParam({ kind: "resource", value }),
    })),
  },
  {
    label: "By role",
    options: roles.map((value) => ({
      label: title(value),
      value: groupParam({ kind: "role", value }),
    })),
  },
];

export const keysForGroup = (group: Group) => {
  if (group.kind === "role") {
    return permissionResources.flatMap((resource) =>
      permissionActions.map((action) => cellKey(group.value, resource, action))
    );
  }

  return permissionActions.flatMap((action) =>
    roles.map((role) => cellKey(role, group.value, action))
  );
};

export const buildGroupView = (
  matrix: readonly PermissionGrantRow[],
  group: Group
) => {
  const stored = new Map(
    matrix.map(
      (cell) =>
        [cellKey(cell.role, cell.resource, cell.action), cell.allowed] as const
    )
  );

  const find = (role: string, resource: string, action: string) =>
    ({
      action,
      allowed: stored.get(cellKey(role, resource, action)) ?? false,
      key: cellKey(role, resource, action),
      resource,
      role,
    }) satisfies PermissionCell;

  const cells =
    group.kind === "role"
      ? permissionResources.flatMap((resource) =>
          permissionActions.map((action) => find(group.value, resource, action))
        )
      : permissionActions.flatMap((action) =>
          roles.map((role) => find(role, group.value, action))
        );

  const rows: MatrixRow[] =
    group.kind === "resource"
      ? permissionActions.map((action) => ({
          cells: roles.map((role) => find(role, group.value, action)),
          key: action,
          label: title(action),
        }))
      : permissionResources.map((resource) => ({
          cells: permissionActions.map((action) =>
            find(group.value, resource, action)
          ),
          key: resource,
          label: title(resource),
        }));

  const columns =
    group.kind === "resource"
      ? roles.map((key) => ({ key, label: title(key) }))
      : permissionActions.map((key) => ({ key, label: title(key) }));

  return {
    allowed: cells.filter((cell) => cell.allowed).length,
    cells,
    columns,
    group,
    label:
      group.kind === "role"
        ? `Role: ${title(group.value)}`
        : `Resource: ${title(group.value)}`,
    param: groupParam(group),
    rows,
    total: cells.length,
  } satisfies GroupView;
};
