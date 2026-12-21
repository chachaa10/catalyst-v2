const integrationPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*\.integration\.test\.ts$/u;

const e2ePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*\.e2e\.spec\.ts$/u;

const importedNames = (node) =>
  node.specifiers.map(
    (specifier) => specifier.imported?.name ?? specifier.imported?.value ?? ""
  );

const createTestFileNaming = (context) => {
  const { physicalFilename } = context;

  const filename = physicalFilename.replaceAll("\\", "/");

  const baseName = filename.split("/").at(-1) ?? "";

  const inIntegration = /(?:^|\/)test\/integration\//u.test(filename);

  const inE2e = /(?:^|\/)test\/e2e\//u.test(filename);

  let reported = false;

  const reportOnce = (node, message) => {
    if (reported) {
      return;
    }

    reported = true;
    context.report({ message, node });
  };

  return {
    ImportDeclaration(node) {
      const { source } = node;
      const { value } = source;
      const names = importedNames(node);

      if (
        inIntegration &&
        (value === "vitest" || value === "vite-plus/test") &&
        names.some((name) => ["describe", "it", "test"].includes(name)) &&
        !integrationPattern.test(baseName)
      ) {
        reportOnce(
          node,
          "Name integration tests <name>.integration.test.ts in apps/web/test/integration/."
        );
      }

      if (
        inE2e &&
        value === "@playwright/test" &&
        names.includes("test") &&
        !e2ePattern.test(baseName)
      ) {
        reportOnce(
          node,
          "Name e2e tests <name>.e2e.spec.ts in apps/web/test/e2e/."
        );
      }
    },
  };
};

const testFileNaming = {
  create: createTestFileNaming,
  meta: {
    docs: {
      description:
        "Require <name>.integration.test.ts in test/integration and <name>.e2e.spec.ts in test/e2e.",
    },
    schema: [],
    type: "problem",
  },
};

export default {
  meta: { name: "catalyst-test-naming" },
  rules: { "test-file-naming": testFileNaming },
};
