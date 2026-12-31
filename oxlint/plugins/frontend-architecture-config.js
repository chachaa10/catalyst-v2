export const frontendWebLibPrefix = "apps/web/src/lib/";

export const frontendLayerPrefixes = {
  navigation: "apps/web/src/lib/navigation/",
  shared: "apps/web/src/lib/components/shared/",
  shell: "apps/web/src/lib/shell/",
};

export const frontendServerLayerPrefix = "apps/web/src/lib/server/";

export const frontendForbiddenLayerPrefixes = [
  "apps/web/src/lib/features/",
  "apps/web/src/lib/admin/",
  "apps/web/src/lib/server/",
];

export const frontendShellTypesPath = "apps/web/src/lib/shell/types";

export const frontendLegacyPrefix = "apps/web/src/lib/components/app";

export const frontendLegacyExactFiles = [
  "apps/web/src/lib/admin/components/page-header.svelte",
  "apps/web/src/lib/admin/components/status-badge.svelte",
  "apps/web/src/lib/admin/components/feedback-state.svelte",
  "apps/web/src/lib/admin/components/confirm-action.svelte",
  "apps/web/src/lib/admin/components/filter-bar.svelte",
  "apps/web/src/lib/admin/components/filter-input.svelte",
  "apps/web/src/lib/admin/components/filter-select.svelte",
  "apps/web/src/lib/admin/components/pager.svelte",
  "apps/web/src/lib/admin/navigation.ts",
  "apps/web/src/lib/admin/page-icons.ts",
  "apps/web/src/lib/admin/identifiers.ts",
  "apps/web/src/lib/features/student/navigation.ts",
  "apps/web/src/lib/features/role-home/components/role-workspace-shell.svelte",
];

export const frontendRoleLayouts = {
  admin: { serverRole: "admin", shell: "admin-shell.svelte" },
  adviser: { serverRole: "adviser", shell: "adviser-shell.svelte" },
  auditor: { serverRole: null, shell: "auditor-shell.svelte" },
  "company-representative": {
    serverRole: "representative",
    shell: "employer-shell.svelte",
  },
  student: { serverRole: "student", shell: "student-shell.svelte" },
};

export const frontendRoleServerDirectories = [
  "admin",
  "adviser",
  "representative",
  "student",
];
