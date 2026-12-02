/** Client-safe shapes for one permission group. Core imports stay on the server. */
export interface Group {
  kind: "role" | "resource";
  value: string;
}

export interface PermissionCell {
  action: string;
  allowed: boolean;
  key: string;
  resource: string;
  role: string;
}

export interface MatrixRow {
  cells: PermissionCell[];
  key: string;
  label: string;
}

export interface MatrixColumn {
  key: string;
  label: string;
}

export interface GroupView {
  allowed: number;
  cells: PermissionCell[];
  columns: MatrixColumn[];
  group: Group;
  label: string;
  param: string;
  rows: MatrixRow[];
  total: number;
}

export interface MatrixSuccess {
  allowed: string[];
  group: string;
  status: "changed" | "unchanged";
}

export interface MatrixFailure {
  group: string;
  status: "failure";
  error: string;
  values: string[];
}

export interface GroupOption {
  label: string;
  value: string;
}

export interface GroupOptionSet {
  label: string;
  options: GroupOption[];
}

export const cellKey = (role: string, resource: string, action: string) =>
  `${role}:${resource}:${action}`;

export const groupParam = (group: Group) => `${group.kind}:${group.value}`;

export const title = (value: string) =>
  value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

export const allowedKeys = (cells: readonly PermissionCell[]) =>
  cells.filter((cell) => cell.allowed).map((cell) => cell.key);
