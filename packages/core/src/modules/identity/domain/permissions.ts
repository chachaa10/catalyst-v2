import type { Role } from "@core/shared/roles";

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
  "placement_hold",
  "overtime_authorization",
  "work_summary",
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
  "archive",
  "restore",
  "state",
  "import",
  "decide",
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

export type PermissionGrant = `${PermissionResource}:${PermissionAction}`;

export const grantKey = (
  resource: PermissionResource,
  action: PermissionAction
) => `${resource}:${action}` satisfies PermissionGrant;

const grantSet = (
  resources: readonly PermissionResource[],
  actions: readonly PermissionAction[]
) =>
  resources.flatMap((resource) =>
    actions.map((action) => grantKey(resource, action))
  );

const allResources = permissionResources;
const readOnly = ["read"] as const;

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
    company: readOnly,
    membership: ["read", "decide"],
    company_document: ["read"],
    case: ["read", "assign", "reopen"],
    accreditation: ["read"],
    posting: ["read"],
    application: ["read"],
    interview: ["read"],
    offer: ["read"],
    time_entry: ["read"],
    weekly_report: ["read"],
    evaluation: readOnly,
    completion: readOnly,
    announcement: ["read", "create", "update"],
    document: ["read", "download"],
    report: ["read", "export"],
    audit: ["read", "export"],
    archive: ["read", "restore"],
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
    placement_hold: ["read", "create", "update"],
    moa: ["read", "create", "decide"],
    overtime_authorization: ["read", "decide"],
    work_summary: ["read", "update"],
    narrative_report: ["read", "decide"],
    document: ["read", "download", "upload", "review"],
    time_entry: ["read", "decide"],
    weekly_report: ["read", "decide"],
    evaluation: ["read", "create"],
    completion: ["read", "decide"],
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
    placement_hold: ["read"],
    moa: ["read"],
    overtime_authorization: ["read", "create"],
    work_summary: ["read"],
    journal: ["read", "create", "update", "delete"],
    narrative_report: ["read", "create"],
    document: ["read", "download", "upload"],
    time_entry: ["read", "create", "update"],
    weekly_report: ["read", "create", "delete"],
    evaluation: readOnly,
    completion: readOnly,
    announcement: readOnly,
    report: readOnly,
    data_request: ["read", "create"],
  },
  company_representative: {
    account: ["read", "update"],
    term: readOnly,
    company: ["read", "create", "update"],
    membership: ["read", "create"],
    company_document: ["read", "upload"],
    case: ["read", "create"],
    posting: [
      "read",
      "create",
      "update",
      "publish",
      "close",
      "reopen",
      "archive",
    ],
    application: ["read", "review"],
    interview: ["read", "create"],
    offer: ["read", "create", "withdraw"],
    placement: readOnly,
    work_summary: ["read"],
    document: ["read", "download", "upload"],
    report: ["read", "export"],
  },
  auditor: {
    account: ["read", "update"],
    term: readOnly,
    company: ["read", "archive", "restore"],
    posting: ["read", "state", "review"],
    company_document: ["read", "decide"],
    moa: ["read"],
    case: ["read", "decide", "assign"],
    accreditation: readOnly,
    document: ["read", "download"],
    report: ["read", "export"],
  },
};

export const defaultGrantsFor = (role: Role) => {
  const entries = matrix[role];

  return Object.entries(entries).flatMap(([resource, actions]) => {
    if (!isPermissionResource(resource)) {
      return [];
    }

    return grantSet([resource], actions.filter(isPermissionAction));
  });
};

export interface PermissionGrantRow {
  action: PermissionAction;
  allowed: boolean;
  resource: PermissionResource;
  role: Role;
}

export const lockoutCriticalGrants: readonly PermissionGrant[] = [
  grantKey("account", "read"),
  grantKey("account", "create"),
  grantKey("account", "update"),
  grantKey("account", "deactivate"),
  grantKey("permission", "read"),
  grantKey("permission", "update"),
];

export const blocksAdminLockout = (
  grants: readonly {
    action: string;
    allowed: boolean;
    resource: string;
    role: string;
  }[]
) => {
  const admin = new Map<string, boolean>();

  for (const grant of grants) {
    const resource = grant.resource.toLowerCase();
    const action = grant.action.toLowerCase();

    if (
      grant.role.toLowerCase() === "admin" &&
      isPermissionResource(resource) &&
      isPermissionAction(action)
    ) {
      admin.set(`${resource}:${action}`, grant.allowed);
    }
  }

  return lockoutCriticalGrants.some((grant) => admin.get(grant) !== true);
};

export const isPermissionResource = (
  value: string
): value is PermissionResource =>
  permissionResources.some((resource) => resource === value);

export const isPermissionAction = (value: string): value is PermissionAction =>
  permissionActions.some((action) => action === value);

export const allGrantKeys: readonly PermissionGrant[] = grantSet(allResources, [
  ...permissionActions,
]);

export const grantKeysForResource = (resource: PermissionResource) =>
  permissionActions.map((action) => grantKey(resource, action));
