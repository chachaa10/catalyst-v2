import path from "node:path";

import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, expect, test } from "vite-plus/test";

import architecture from "./architecture.js";

RuleTester.describe = (name, run) => {
  describe(name, () => {
    run();
  });
};

RuleTester.it = (name, run) => {
  test(name, () => {
    expect(() => {
      run();
    }).not.toThrow();
  });
};

const tester = new RuleTester({
  cwd: process.cwd(),
  languageOptions: { parserOptions: { lang: "ts" } },
});

const persistenceFile =
  "/repo/packages/core/src/modules/notifications/persistence/repo.ts";

const applicationFile =
  "/repo/packages/core/src/modules/placements/application/service.ts";

const rawTransactionFile =
  "/repo/packages/core/src/modules/notifications/persistence/repo.ts";

const sharedTransactionFile = "/repo/packages/core/src/shared/transaction.ts";

tester.run("no-prisma-7", architecture.rules["no-prisma-7"], {
  valid: [
    {
      code: 'import { createPrismaClient } from "@catalyst-v2/db";',
      filename: persistenceFile,
    },
    {
      code: 'import type { Contract } from "@catalyst-v2/db/generated8";',
      filename: persistenceFile,
    },
    {
      code: "await db.orm.public.User.where({ id: 1 }).first();",
      filename: persistenceFile,
    },
    {
      code: 'if (info.sqlState !== "23505") return false;',
      filename: persistenceFile,
    },
  ],
  invalid: [
    {
      code: 'import { PrismaClient } from "@prisma/client";',
      filename: persistenceFile,
      errors: [{ messageId: "import" }],
    },
    {
      code: 'import { PrismaPg } from "@prisma/adapter-pg";',
      filename: persistenceFile,
      errors: [{ messageId: "import" }],
    },
    {
      code: 'import type { Prisma } from "@catalyst-v2/db/generated";',
      filename: persistenceFile,
      errors: [{ messageId: "import" }],
    },
    {
      code: "await db.user.findMany({});",
      filename: persistenceFile,
      errors: [{ messageId: "query" }],
    },
    {
      code: "await db.$queryRaw`SELECT 1`;",
      filename: persistenceFile,
      errors: [{ messageId: "query" }],
    },
    {
      code: 'if (error.code === "P2002") return true;',
      filename: persistenceFile,
      errors: [{ messageId: "errorCode" }],
    },
    {
      code: "if (error instanceof PrismaClientKnownRequestError) return true;",
      filename: persistenceFile,
      errors: [{ messageId: "errorType" }],
    },
  ],
});

tester.run(
  "persistence-public-imports",
  architecture.rules["persistence-public-imports"],
  {
    valid: [
      {
        code: 'import { x } from "@core/modules/notifications/domain/notification";',
        filename: persistenceFile,
      },
      {
        code: 'import { x } from "@core/modules/audit/audit.public";',
        filename: persistenceFile,
      },
      {
        code: 'import { x } from "@catalyst-v2/core/audit";',
        filename: persistenceFile,
      },
    ],
    invalid: [
      {
        code: 'import { x } from "@core/modules/applications/domain/application";',
        filename: persistenceFile,
        errors: [{ messageId: "internal" }],
      },
      {
        code: 'import { x } from "@core/modules/audit/domain/audit";',
        filename: persistenceFile,
        errors: [{ messageId: "internal" }],
      },
      {
        code: 'import type { x } from "../../applications/application/application-errors";',
        filename: persistenceFile,
        errors: [{ messageId: "internal" }],
      },
    ],
  }
);

tester.run(
  "persistence-no-raw-writes",
  architecture.rules["persistence-no-raw-writes"],
  {
    valid: [
      {
        code: 'import { appendAuditRow } from "@core/modules/audit/audit.public";',
        filename: "/repo/packages/core/src/modules/audit/persistence/repo.ts",
      },
      {
        code: 'import { appendNoticeOutbox } from "@catalyst-v2/core/notifications";',
        filename:
          "/repo/packages/core/src/modules/notifications/persistence/repo.ts",
      },
      {
        code: 'import { recordAuditEvent } from "@core/modules/audit/audit.public";',
        filename: persistenceFile,
      },
    ],
    invalid: [
      {
        code: 'import { appendAuditRow } from "@core/modules/audit/audit.public";',
        filename: persistenceFile,
        errors: [{ messageId: "rawWrite" }],
      },
      {
        code: 'import { appendNoticeOutbox } from "@catalyst-v2/core/notifications";',
        filename:
          "/repo/packages/core/src/modules/placements/persistence/repo.ts",
        errors: [{ messageId: "rawWrite" }],
      },
      {
        code: 'export { appendAuditRow } from "../../audit/audit.public";',
        filename: persistenceFile,
        errors: [{ messageId: "rawWrite" }],
      },
    ],
  }
);

tester.run(
  "application-no-persistence",
  architecture.rules["application-no-persistence"],
  {
    valid: [
      {
        code: 'import { x } from "../domain/external-registration";',
        filename: applicationFile,
      },
      {
        code: 'import { x } from "./ports/external-registration-repository";',
        filename: applicationFile,
      },
      {
        code: 'import { x } from "@core/modules/audit/audit.public";',
        filename: applicationFile,
      },
    ],
    invalid: [
      {
        code: 'import { x } from "../persistence/prisma-external-registration-repository";',
        filename: applicationFile,
        errors: [{ messageId: "persistence" }],
      },
      {
        code: 'import type { x } from "@core/modules/audit/persistence/prisma-audit-repository";',
        filename: applicationFile,
        errors: [{ messageId: "persistence" }],
      },
    ],
  }
);

tester.run(
  "application-no-database-access",
  architecture.rules["application-no-database-access"],
  {
    valid: [
      {
        code: 'import { mapTransactionFailure } from "@core/shared/transaction";',
        filename: applicationFile,
      },
      {
        code: 'import type { DatabaseClient } from "@core/shared/transaction";',
        filename: applicationFile,
      },
      {
        code: 'import { withActiveDatabase } from "@core/shared/transaction";',
        filename:
          "/repo/packages/core/src/modules/identity/application/transaction.ts",
      },
      {
        code: 'import { mapTransactionFailure } from "@core/shared/transaction";',
        filename: persistenceFile,
      },
    ],
    invalid: [
      {
        code: 'import { withActiveDatabase } from "@core/shared/transaction";',
        filename: applicationFile,
        errors: [{ messageId: "database" }],
      },
      {
        code: 'import { withActiveDatabase as activeDb } from "@core/shared/transaction";',
        filename: applicationFile,
        errors: [{ messageId: "database" }],
      },
      {
        code: 'import { repositoryOnActiveDatabase } from "@core/shared/transaction";',
        filename: applicationFile,
        errors: [{ messageId: "database" }],
      },
      {
        code: 'import { withActiveDatabase } from "../../../shared/transaction";',
        filename: applicationFile,
        errors: [{ messageId: "database" }],
      },
      {
        code: 'export { withActiveDatabase } from "@core/shared/transaction";',
        filename: applicationFile,
        errors: [{ messageId: "database" }],
      },
    ],
  }
);

tester.run(
  "transaction-service-only",
  architecture.rules["transaction-service-only"],
  {
    valid: [
      {
        code: "const run = () => db.$transaction(async (tx) => tx);",
        filename: sharedTransactionFile,
      },
      {
        code: 'type Tx = Database["$transaction"];',
        filename: rawTransactionFile,
      },
      {
        code: "const run = () => withTransaction(effect);",
        filename: rawTransactionFile,
      },
    ],
    invalid: [
      {
        code: "const run = () => db.$transaction(async (tx) => tx);",
        filename: rawTransactionFile,
        errors: [{ messageId: "transaction" }],
      },
      {
        code: "const run = () => prisma.$transaction(async (tx) => tx);",
        filename: rawTransactionFile,
        errors: [{ messageId: "transaction" }],
      },
    ],
  }
);

const localUnion = `type Failure = AlphaError | BetaError;
declare const unreachable: (value: never) => never;
const map = (error: Failure) => {
  switch (error._tag) {`;

tester.run(
  "exhaustive-error-mapping",
  architecture.rules["exhaustive-error-mapping"],
  {
    valid: [
      {
        code: `${localUnion}
    case "AlphaError": return "a";
    case "BetaError": return "b";
    default: return unreachable(error);
  }
};`,
        filename: "/repo/apps/web/src/lib/server/error-mapping.ts",
      },
      {
        code: `type Issue = AlphaIssue | BetaIssue;
const walk = (issue: Issue) => {
  switch (issue._tag) {
    case "AlphaIssue": return 1;
    default: return 0;
  }
};`,
        filename: "/repo/apps/web/src/lib/server/error-message.server.ts",
      },
      {
        code: `type Failure = AlphaError | BetaError;
declare const unreachable: (value: never) => never;
const map: (error: Failure) => string = (error) => {
  switch (error._tag) {
    case "AlphaError": return "a";
    case "BetaError": return "b";
    default: return unreachable(error);
  }
};`,
        filename: "/repo/apps/web/src/lib/server/error-mapping.ts",
      },
    ],
    invalid: [
      {
        code: `${localUnion}
    case "AlphaError": return "a";
    default: return unreachable(error);
  }
};`,
        filename: "/repo/apps/web/src/lib/server/error-mapping.ts",
        errors: [{ messageId: "missingCase" }],
      },
      {
        code: `type Failure = AlphaError | BetaError;
declare const unreachable: (value: never) => never;
const map: (error: Failure) => string = (error) => {
  switch (error._tag) {
    case "AlphaError": return "a";
    default: return unreachable(error);
  }
};`,
        filename: "/repo/apps/web/src/lib/server/error-mapping.ts",
        errors: [{ messageId: "missingCase" }],
      },
      {
        code: `const map = (error: { _tag: string }) => {
  switch (error._tag) {
    case "AlphaError": return "a";
  }
};`,
        filename: "/repo/apps/web/src/lib/server/error-mapping.ts",
        errors: [{ messageId: "missingDefault" }],
      },
      {
        code: `import type { ApplicationError } from "@catalyst-v2/core/applications";
declare const unreachable: (value: never) => never;
const map = (error: ApplicationError) => {
  switch (error._tag) {
    case "ApplicationValidationError": return 1;
    case "ApplicationNotFoundError": return 2;
    case "ApplicationForbiddenError": return 3;
    case "ApplicationConflictError": return 4;
    default: return unreachable(error);
  }
};`,
        filename: path.join(
          process.cwd(),
          "apps/web/src/lib/server/module-error-mapping.server.ts"
        ),
        errors: [{ messageId: "missingCase" }],
      },
    ],
  }
);

tester.run(
  "frontend-layer-imports",
  architecture.rules["frontend-layer-imports"],
  {
    valid: [
      {
        code: 'import type { AppBreadcrumb } from "#lib/shell/types.ts";',
        filename: "/repo/apps/web/src/lib/navigation/work-nav.ts",
      },
      {
        code: 'import { toAppPath } from "#lib/navigation/app-path.js";',
        filename: "/repo/apps/web/src/lib/components/shared/filter-bar.svelte",
      },
      {
        code: 'import { roleBreadcrumbs } from "#lib/navigation/role-breadcrumbs.ts";',
        filename: "/repo/apps/web/src/lib/shell/role-shell.svelte",
      },
    ],
    invalid: [
      {
        code: 'import { x } from "#lib/features/student/format.ts";',
        filename: "/repo/apps/web/src/lib/navigation/work-nav.ts",
        errors: [{ messageId: "layer" }],
      },
      {
        code: 'import { x } from "#lib/admin/format.ts";',
        filename: "/repo/apps/web/src/lib/shell/role-shell.svelte",
        errors: [{ messageId: "layer" }],
      },
      {
        code: 'import { x } from "#lib/server/admin.server.ts";',
        filename: "/repo/apps/web/src/lib/components/shared/page-header.svelte",
        errors: [{ messageId: "layer" }],
      },
      {
        code: 'import { AppBreadcrumb } from "#lib/shell/types.ts";',
        filename: "/repo/apps/web/src/lib/navigation/work-nav.ts",
        errors: [{ messageId: "layer" }],
      },
      {
        code: 'import { x } from "../features/student/format.ts";',
        filename: "/repo/apps/web/src/lib/shell/role-shell.svelte",
        errors: [{ messageId: "layer" }],
      },
    ],
  }
);

tester.run(
  "no-legacy-frontend-imports",
  architecture.rules["no-legacy-frontend-imports"],
  {
    valid: [
      {
        code: 'import PageHeader from "#lib/components/shared/page-header.svelte";',
        filename: "/repo/apps/web/src/routes/(admin)/admin/+page.svelte",
      },
      {
        code: 'import ReviewQueue from "#lib/admin/components/correction-review.svelte";',
        filename: "/repo/apps/web/src/routes/(admin)/admin/+page.svelte",
      },
    ],
    invalid: [
      {
        code: 'import Flex from "#lib/components/app/flexible-table.svelte";',
        filename: "/repo/apps/web/src/lib/shell/role-shell.svelte",
        errors: [{ messageId: "legacy" }],
      },
      {
        code: 'import StatusBadge from "#lib/admin/components/status-badge.svelte";',
        filename: "/repo/apps/web/src/routes/(student)/+page.svelte",
        errors: [{ messageId: "legacy" }],
      },
      {
        code: 'import { adminNav } from "#lib/admin/navigation.ts";',
        filename: "/repo/apps/web/src/lib/navigation/work-nav.ts",
        errors: [{ messageId: "legacy" }],
      },
      {
        code: 'import { pageIcons } from "#lib/admin/page-icons.ts";',
        filename: "/repo/apps/web/src/lib/admin/format.ts",
        errors: [{ messageId: "legacy" }],
      },
      {
        code: 'import { formatId } from "#lib/admin/identifiers.ts";',
        filename: "/repo/apps/web/src/lib/admin/format.ts",
        errors: [{ messageId: "legacy" }],
      },
      {
        code: 'import { studentBreadcrumbs } from "#lib/features/student/navigation.ts";',
        filename: "/repo/apps/web/src/lib/shell/student-shell.svelte",
        errors: [{ messageId: "legacy" }],
      },
      {
        code: 'import RoleWorkspaceShell from "#lib/features/role-home/components/role-workspace-shell.svelte";',
        filename: "/repo/apps/web/src/routes/(adviser)/adviser/+page.svelte",
        errors: [{ messageId: "legacy" }],
      },
      {
        code: 'const load = () => import("#lib/components/app/app-shell.svelte");',
        filename: "/repo/apps/web/src/lib/shell/app-shell.svelte",
        errors: [{ messageId: "legacy" }],
      },
    ],
  }
);

tester.run(
  "role-layout-shell-only",
  architecture.rules["role-layout-shell-only"],
  {
    valid: [
      {
        code: 'import AdminShell from "#lib/shell/admin-shell.svelte";',
        filename: "/repo/apps/web/src/routes/(admin)/admin/+layout.svelte",
      },
      {
        code: 'import StudentShell from "#lib/shell/student-shell.svelte";',
        filename: "/repo/apps/web/src/routes/(student)/+layout.svelte",
      },
    ],
    invalid: [
      {
        code: 'import AdminShell from "#lib/shell/admin-shell.svelte";\nimport { activePage } from "#lib/navigation/work-nav.ts";',
        filename: "/repo/apps/web/src/routes/(admin)/admin/+layout.svelte",
        errors: [{ messageId: "layout" }],
      },
      {
        code: 'import AdminShell from "#lib/shell/admin-shell.svelte";\nimport { formatDate } from "#lib/admin/format.ts";',
        filename: "/repo/apps/web/src/routes/(admin)/admin/+layout.svelte",
        errors: [{ messageId: "layout" }],
      },
      {
        code: "const value = 1;",
        filename: "/repo/apps/web/src/routes/(student)/+layout.svelte",
        errors: [{ messageId: "missingShell" }],
      },
      {
        code: 'import EmployerShell from "#lib/shell/employer-shell.svelte";\nimport StudentShell from "#lib/shell/student-shell.svelte";',
        filename:
          "/repo/apps/web/src/routes/(company-representative)/company-representative/+layout.svelte",
        errors: [{ messageId: "layout" }],
      },
    ],
  }
);

tester.run(
  "role-layout-cross-role-server",
  architecture.rules["role-layout-cross-role-server"],
  {
    valid: [
      {
        code: 'import { requireAdmin } from "#lib/server/admin.server.ts";\nimport { readAdminSetup } from "#lib/server/admin/setup-facts.server.ts";',
        filename: "/repo/apps/web/src/routes/(admin)/admin/+layout.server.ts",
      },
      {
        code: 'import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";',
        filename: "/repo/apps/web/src/routes/(student)/+layout.server.ts",
      },
      {
        code: 'import { readSecurityPage } from "#lib/server/security/account-security.server.ts";\nimport { readInboxPage } from "#lib/server/communication/inbox.server.ts";',
        filename:
          "/repo/apps/web/src/routes/(admin)/admin/settings/security/+page.server.ts",
      },
      {
        code: 'import { openInboxAttachmentForActor } from "#lib/server/communication/inbox.server.ts";',
        filename:
          "/repo/apps/web/src/routes/(company-representative)/company-representative/inbox/[thread]/files/[fileId]/+server.ts",
      },
    ],
    invalid: [
      {
        code: 'import { readSecurityPage } from "#lib/server/student/account/security.server.ts";',
        filename:
          "/repo/apps/web/src/routes/(admin)/admin/settings/security/+page.server.ts",
        errors: [{ messageId: "crossRole" }],
      },
      {
        code: 'import { loadAdviserForms } from "#lib/server/adviser/forms.server.ts";',
        filename:
          "/repo/apps/web/src/routes/(company-representative)/company-representative/inbox/+page.server.ts",
        errors: [{ messageId: "crossRole" }],
      },
      {
        code: 'import { readInboxPage } from "#lib/server/student/communication/inbox.server.ts";',
        filename:
          "/repo/apps/web/src/routes/(auditor)/auditor/queue/+page.server.ts",
        errors: [{ messageId: "crossRole" }],
      },
      {
        code: 'import { readAdminSetup } from "#lib/server/admin/setup-facts.server.ts";',
        filename: "/repo/apps/web/src/routes/(student)/+layout.server.ts",
        errors: [{ messageId: "crossRole" }],
      },
      {
        code: 'import { loadAdviserForms } from "#lib/server/adviser/forms.server.ts";',
        filename:
          "/repo/apps/web/src/routes/(company-representative)/company-representative/+layout.server.ts",
        errors: [{ messageId: "crossRole" }],
      },
      {
        code: 'import { loadStudentSession } from "#lib/server/student/session.server.ts";',
        filename:
          "/repo/apps/web/src/routes/(auditor)/auditor/+layout.server.ts",
        errors: [{ messageId: "crossRole" }],
      },
    ],
  }
);
