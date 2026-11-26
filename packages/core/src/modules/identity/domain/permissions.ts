import type { Role } from "../../../shared/roles";

/**
 * The fixed permission vocabulary.
 * A new resource or action needs a design change, not a code edit.
 */
export const permissionResources = [
  "account",
  "permission",
  "invitation",
  "term",
  "section",
  "section_course",
  "course",
  "program_hours_target",
  "student",
  "enrollment",
  "company",
  "membership",
  "company_document",
  "moa",
  "case",
  "accreditation",
  "posting",
  "application",
  "interview",
  "offer",
  "placement",
  "clearance_folder",
  "journal",
  "narrative_report",
  "time_entry",
  "weekly_report",
  "evaluation",
  "completion",
  "announcement",
  "document",
  "report",
  "audit",
  "archive",
  "data_request",
] as const;

export type PermissionResource = (typeof permissionResources)[number];

export const permissionActions = [
  "read",
  "create",
  "update",
  "delete",
  "deactivate",
  "state",
  "import",
  "decide",
  "suspend",
  "reinstate",
  "assign",
  "reopen",
  "end",
  "move",
  "publish",
  "close",
  "upload",
  "download",
  "review",
  "withdraw",
  "respond",
  "confirm",
  "override",
  "export",
  "comment",
] as const;

export type PermissionAction = (typeof permissionActions)[number];

/** One grant key: `resource:action`. */
export type PermissionGrant = `${PermissionResource}:${PermissionAction}`;

export const grantKey = (
  resource: PermissionResource,
  action: PermissionAction
): PermissionGrant => `${resource}:${action}`;

const grantSet = (
  resources: readonly PermissionResource[],
  actions: readonly PermissionAction[]
): PermissionGrant[] =>
  resources.flatMap((resource) =>
    actions.map((action) => grantKey(resource, action))
  );

const allResources = permissionResources;
const readOnly = ["read"] as const;

/**
 * The default grant set from the shared permission matrix.
 * The admin edits the grant rows on the matrix screen. This set seeds the rows
 * and covers a role while the rows are absent.
 */
const matrix: Record<
  Role,
  Partial<Record<PermissionResource, readonly PermissionAction[]>>
> = {
  admin: {
    account: ["read", "create", "update", "deactivate"],
    permission: ["read", "update"],
    invitation: ["create"],
    term: ["read", "create", "update", "state"],
    section: ["read", "create", "update"],
    section_course: ["read", "create", "update"],
    course: ["read", "update"],
    program_hours_target: readOnly,
    student: ["read", "create", "import", "update"],
    enrollment: ["read", "update"],
    company: ["read", "decide", "suspend", "reinstate"],
    membership: ["read", "decide"],
    company_document: ["read"],
    moa: ["read"],
    case: ["read", "assign", "reopen"],
    accreditation: ["read"],
    posting: ["read"],
    application: ["read"],
    interview: ["read"],
    offer: ["read"],
    placement: ["read", "end", "move"],
    time_entry: ["read"],
    weekly_report: ["read"],
    evaluation: ["read", "reopen"],
    completion: ["read", "override"],
    announcement: ["read"],
    document: ["read", "download"],
    report: ["read", "export"],
    audit: ["read"],
    archive: ["read"],
    data_request: ["read", "decide"],
  },
  adviser: {
    account: ["read", "update"],
    term: readOnly,
    section: readOnly,
    section_course: readOnly,
    course: readOnly,
    program_hours_target: ["read", "update"],
    student: readOnly,
    enrollment: readOnly,
    company: readOnly,
    placement: readOnly,
    clearance_folder: ["read", "decide"],
    narrative_report: ["read", "decide"],
    document: ["read", "download", "upload"],
    time_entry: readOnly,
    weekly_report: ["read", "decide"],
    evaluation: ["read", "create"],
    completion: ["read", "confirm"],
    announcement: ["read", "create", "update", "delete"],
    report: ["read", "export"],
  },
  student: {
    account: ["read", "update"],
    term: readOnly,
    section: readOnly,
    section_course: readOnly,
    course: readOnly,
    program_hours_target: readOnly,
    student: readOnly,
    enrollment: readOnly,
    company: readOnly,
    posting: readOnly,
    application: ["read", "create", "withdraw"],
    interview: readOnly,
    offer: ["read", "respond"],
    placement: readOnly,
    clearance_folder: ["read", "create"],
    journal: ["read", "create", "update", "delete"],
    narrative_report: ["read", "create"],
    document: ["read", "download", "upload"],
    time_entry: ["read", "create", "update"],
    weekly_report: ["read", "create"],
    evaluation: readOnly,
    completion: readOnly,
    announcement: readOnly,
    report: readOnly,
    data_request: ["read", "create"],
  },
  employer: {
    account: ["read", "update"],
    term: readOnly,
    company: ["read", "create", "update"],
    membership: ["read", "create"],
    company_document: ["read", "upload"],
    moa: ["read", "upload"],
    case: ["read", "create"],
    accreditation: readOnly,
    posting: ["read", "create", "update", "publish", "close", "reopen"],
    application: ["read", "review"],
    interview: ["read", "create"],
    offer: ["read", "create", "withdraw"],
    placement: readOnly,
    time_entry: ["read", "decide"],
    weekly_report: ["read", "comment"],
    evaluation: ["read", "create"],
    completion: ["read", "confirm"],
    document: ["read", "download", "upload"],
    report: ["read", "export"],
  },
  auditor: {
    account: ["read", "update"],
    term: readOnly,
    company: readOnly,
    company_document: ["read", "decide"],
    moa: ["read", "decide"],
    case: ["read", "decide", "assign"],
    accreditation: readOnly,
    document: ["read", "download"],
    report: ["read", "export"],
  },
};

export const defaultGrantsFor = (role: Role): PermissionGrant[] => {
  const entries = matrix[role];
  return Object.entries(entries).flatMap(([resource, actions]) =>
    grantSet([resource as PermissionResource], actions as PermissionAction[])
  );
};

/** One cell in the permission matrix. */
export interface PermissionGrantRow {
  action: PermissionAction;
  allowed: boolean;
  resource: PermissionResource;
  role: Role;
}

/** The admin must keep these grants, or the school locks itself out. */
export const lockoutCriticalGrants: readonly PermissionGrant[] = [
  grantKey("account", "read"),
  grantKey("account", "create"),
  grantKey("account", "update"),
  grantKey("account", "deactivate"),
  grantKey("permission", "read"),
  grantKey("permission", "update"),
];

/** A save that drops a critical admin grant would lock out every admin. */
export const blocksAdminLockout = (
  grants: readonly {
    action: string;
    allowed: boolean;
    resource: string;
    role: string;
  }[]
): boolean => {
  const admin = new Set(
    grants
      .filter((grant) => grant.role.toLowerCase() === "admin" && grant.allowed)
      .map((grant) => `${grant.resource}:${grant.action}`)
  );
  return lockoutCriticalGrants.some((grant) => !admin.has(grant));
};

export const isPermissionResource = (
  value: string
): value is PermissionResource =>
  (permissionResources as readonly string[]).includes(value);

export const isPermissionAction = (value: string): value is PermissionAction =>
  (permissionActions as readonly string[]).includes(value);

/** Every grant key, in matrix order. */
export const allGrantKeys: readonly PermissionGrant[] = grantSet(allResources, [
  ...permissionActions,
]);

export const grantKeysForResource = (
  resource: PermissionResource
): readonly PermissionGrant[] =>
  permissionActions.map((action) => grantKey(resource, action));
