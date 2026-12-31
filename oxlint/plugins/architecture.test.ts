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
