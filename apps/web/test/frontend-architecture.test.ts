import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { checkSource } from "../scripts/frontend-architecture.ts";

const repoRoot = path.join(import.meta.dirname, "..", "..", "..");
const sourceRoot = path.join(repoRoot, "apps", "web", "src");

const listSourceFiles = (directory: string) => {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...listSourceFiles(full));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".ts") || entry.name.endsWith(".svelte"))
    ) {
      files.push(full);
    }
  }

  return files;
};

const relativeFile = (file: string) =>
  path.relative(repoRoot, file).split(path.sep).join("/");

const rulesFor = (filePath: string, source: string) =>
  checkSource(filePath, source).map((issue) => issue.rule);

const adminLayout = "apps/web/src/routes/(admin)/admin/+layout.svelte";

const studentLayoutServer = "apps/web/src/routes/(student)/+layout.server.ts";

const navigationFile = "apps/web/src/lib/navigation/work-nav.ts";

const sharedFile = "apps/web/src/lib/components/shared/page-header.svelte";

const shellFile = "apps/web/src/lib/shell/role-shell.svelte";

describe("frontend layer imports", () => {
  it("rejects feature, admin, server and shell runtime imports from shell and shared UI", () => {
    expect(
      rulesFor(
        shellFile,
        'import { x } from "#lib/features/student/format.ts";'
      )
    ).toStrictEqual(["frontend-layer-imports"]);

    expect(
      rulesFor(shellFile, 'import { x } from "#lib/admin/format.ts";')
    ).toStrictEqual(["frontend-layer-imports"]);

    expect(
      rulesFor(sharedFile, 'import { x } from "#lib/server/admin.server.ts";')
    ).toStrictEqual(["frontend-layer-imports"]);

    expect(
      rulesFor(sharedFile, 'import { x } from "#lib/shell/role-shell.svelte";')
    ).toStrictEqual(["frontend-layer-imports"]);

    expect(
      rulesFor(
        navigationFile,
        'import { x } from "#lib/shell/role-shell.svelte";'
      )
    ).toStrictEqual(["frontend-layer-imports"]);
  });

  it("keeps navigation and shared UI independent of feature, admin and server code", () => {
    expect(
      rulesFor(
        navigationFile,
        'import { x } from "#lib/features/student/format.ts";'
      )
    ).toStrictEqual(["frontend-layer-imports"]);

    expect(
      rulesFor(navigationFile, 'import { x } from "#lib/admin/format.ts";')
    ).toStrictEqual(["frontend-layer-imports"]);

    expect(
      rulesFor(
        navigationFile,
        'import { x } from "#lib/server/admin.server.ts";'
      )
    ).toStrictEqual(["frontend-layer-imports"]);

    expect(
      rulesFor(
        sharedFile,
        'import { x } from "#lib/features/student/format.ts";'
      )
    ).toStrictEqual(["frontend-layer-imports"]);
  });

  it("allows navigation and type-only shell types", () => {
    expect(
      checkSource(
        navigationFile,
        'import type { AppBreadcrumb } from "#lib/shell/types.ts";'
      )
    ).toStrictEqual([]);

    expect(
      checkSource(
        sharedFile,
        'import { toAppPath } from "#lib/navigation/app-path.js";'
      )
    ).toStrictEqual([]);

    expect(
      checkSource(
        shellFile,
        'import { roleBreadcrumbs } from "#lib/navigation/role-breadcrumbs.ts";'
      )
    ).toStrictEqual([]);
  });

  it("resolves relative imports into forbidden layers", () => {
    expect(
      rulesFor(shellFile, 'import { x } from "../features/student/format.ts";')
    ).toStrictEqual(["frontend-layer-imports"]);
  });
});

describe("legacy frontend imports", () => {
  const legacyPaths = [
    "#lib/components/app/app-shell.svelte",
    "#lib/components/app/flexible-table.svelte",
    "#lib/admin/components/page-header.svelte",
    "#lib/admin/components/status-badge.svelte",
    "#lib/admin/components/feedback-state.svelte",
    "#lib/admin/components/confirm-action.svelte",
    "#lib/admin/components/filter-bar.svelte",
    "#lib/admin/components/filter-input.svelte",
    "#lib/admin/components/filter-select.svelte",
    "#lib/admin/components/pager.svelte",
    "#lib/admin/navigation.ts",
    "#lib/admin/page-icons.ts",
    "#lib/admin/identifiers.ts",
    "#lib/features/student/navigation.ts",
    "#lib/features/role-home/components/role-workspace-shell.svelte",
  ];

  it("rejects every deleted frontend path in TypeScript and Svelte", () => {
    for (const legacyPath of legacyPaths) {
      expect(
        rulesFor(
          "apps/web/src/routes/(admin)/admin/+page.svelte",
          `\timport { x } from "${legacyPath}";`
        )
      ).toStrictEqual(["no-legacy-frontend-imports"]);

      expect(
        rulesFor(
          "apps/web/src/lib/admin/format.ts",
          `import { x } from "${legacyPath}";`
        )
      ).toStrictEqual(["no-legacy-frontend-imports"]);
    }
  });

  it("rejects dynamic legacy imports", () => {
    expect(
      rulesFor(
        "apps/web/src/lib/shell/app-shell.svelte",
        'const load = () => import("#lib/components/app/app-shell.svelte");'
      )
    ).toStrictEqual(["no-legacy-frontend-imports"]);
  });

  it("allows shared components and Admin-only components", () => {
    expect(
      checkSource(
        "apps/web/src/routes/(admin)/admin/+page.svelte",
        'import PageHeader from "#lib/components/shared/page-header.svelte";\nimport ReviewQueue from "#lib/features/admin/components/correction-review.svelte";'
      )
    ).toStrictEqual([]);
  });
});

describe("role layouts", () => {
  it("allows a thin wrapper around the role shell", () => {
    expect(
      checkSource(
        adminLayout,
        'import type { Snippet } from "svelte";\nimport AdminShell from "#lib/shell/admin-shell.svelte";\nimport type { LayoutData } from "./$types";'
      )
    ).toStrictEqual([]);
  });

  it("rejects navigation, feature, admin, server and other shell imports", () => {
    expect(
      rulesFor(
        adminLayout,
        'import AdminShell from "#lib/shell/admin-shell.svelte";\nimport { activePage } from "#lib/navigation/work-nav.ts";'
      )
    ).toStrictEqual(["role-layout-shell-only"]);

    expect(
      rulesFor(
        adminLayout,
        'import AdminShell from "#lib/shell/admin-shell.svelte";\nimport { formatDate } from "#lib/admin/format.ts";'
      )
    ).toStrictEqual(["role-layout-shell-only"]);

    expect(
      rulesFor(
        adminLayout,
        'import AdminShell from "#lib/shell/admin-shell.svelte";\nimport { x } from "#lib/features/student/format.ts";'
      )
    ).toStrictEqual(["role-layout-shell-only"]);

    expect(
      rulesFor(
        adminLayout,
        'import AdminShell from "#lib/shell/admin-shell.svelte";\nimport { x } from "#lib/server/admin.server.ts";'
      )
    ).toStrictEqual(["role-layout-shell-only"]);
  });

  it("requires the matching role shell", () => {
    expect(rulesFor(adminLayout, "const value = 1;")).toStrictEqual([
      "role-layout-shell-only",
    ]);

    expect(
      rulesFor(
        adminLayout,
        'import StudentShell from "#lib/shell/student-shell.svelte";'
      )
    ).toStrictEqual(["role-layout-shell-only", "role-layout-shell-only"]);
  });

  it("allows role routes to import their own or common server modules", () => {
    expect(
      checkSource(
        "apps/web/src/routes/(admin)/admin/+layout.server.ts",
        'import { requireAdmin } from "#lib/server/admin.server.ts";\nimport { readAdminSetup } from "#lib/server/admin/setup-facts.server.ts";'
      )
    ).toStrictEqual([]);

    expect(
      checkSource(
        "apps/web/src/routes/(admin)/admin/settings/security/+page.server.ts",
        'import { readSecurityPage } from "#lib/server/security/account-security.server.ts";'
      )
    ).toStrictEqual([]);
  });

  it("rejects role route files importing another role server bridge", () => {
    expect(
      rulesFor(
        studentLayoutServer,
        'import { readAdminSetup } from "#lib/server/admin/setup-facts.server.ts";'
      )
    ).toStrictEqual(["role-layout-cross-role-server"]);

    expect(
      rulesFor(
        "apps/web/src/routes/(admin)/admin/settings/security/+page.server.ts",
        'import { readSecurityPage } from "#lib/server/student/account/security.server.ts";'
      )
    ).toStrictEqual(["role-layout-cross-role-server"]);

    expect(
      rulesFor(
        "apps/web/src/routes/(company-representative)/company-representative/inbox/[thread]/files/[fileId]/+server.ts",
        'import { openInboxAttachmentForActor } from "#lib/server/student/communication/inbox.server.ts";'
      )
    ).toStrictEqual(["role-layout-cross-role-server"]);

    expect(
      rulesFor(
        "apps/web/src/routes/(auditor)/auditor/security/+page.server.ts",
        'import { readSecurityPage } from "#lib/server/admin/setup-facts.server.ts";'
      )
    ).toStrictEqual(["role-layout-cross-role-server"]);

    expect(
      rulesFor(
        "apps/web/src/routes/(company-representative)/company-representative/+layout.server.ts",
        'import { loadAdviserForms } from "#lib/server/adviser/forms.server.ts";'
      )
    ).toStrictEqual(["role-layout-cross-role-server"]);
  });
});

describe("repository frontend architecture", () => {
  it("keeps source files free of frontend architecture violations", () => {
    const files = listSourceFiles(sourceRoot).toSorted();

    const issues = files.flatMap((file) =>
      checkSource(relativeFile(file), readFileSync(file, "utf-8"))
    );

    expect(issues).toStrictEqual([]);
  });
});
