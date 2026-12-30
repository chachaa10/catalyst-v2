import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import type { Checkable, FileInfo } from "archunit";
import { projectFiles } from "archunit";
import { beforeAll, describe, expect, it } from "vite-plus/test";

const ARCH_TSCONFIG = "tsconfig.architecture.json";
const TESTS = { except: ["**/*.test.ts", "**/test/**"] };

const MODULE_PATH =
  /^packages\/core\/src\/modules\/(?<moduleName>[^/]+)\/(?<rest>.+)$/u;

const STATIC_IMPORT =
  /^\s*(?:import|export)\s+(?<type>type\s+)?(?:[^;]*?\s+from\s+)?["'](?<source>[^"']+)["']/gmu;

const DYNAMIC_IMPORT = /\bimport\(\s*["'](?<source>[^"']+)["']\s*\)/gu;

interface SourceImport {
  readonly source: string;
  readonly typeOnly: boolean;
}

const normalizePath = (value: string) => value.replaceAll("\\", "/");

const withoutExtension = (value: string) =>
  value.replace(/\.(?:[cm]?[jt]sx?)$/u, "");

const parseImports = (content: string) => {
  const imports: SourceImport[] = [];

  for (const match of content.matchAll(STATIC_IMPORT)) {
    const source = match.groups?.["source"];

    if (source !== undefined) {
      imports.push({
        source,
        typeOnly: match.groups?.["type"] !== undefined,
      });
    }
  }

  for (const match of content.matchAll(DYNAMIC_IMPORT)) {
    const source = match.groups?.["source"];

    if (source !== undefined) {
      imports.push({ source, typeOnly: false });
    }
  }

  return imports;
};

const resolveLocal = (fromFile: string, source: string) => {
  const base = path.posix.dirname(normalizePath(fromFile));

  return path.posix.normalize(path.posix.join(base, source));
};

const resolveImportPath = (fromFile: string, source: string) => {
  if (source.startsWith("@core/")) {
    return normalizePath(`packages/core/src/${source.slice("@core/".length)}`);
  }

  if (source.startsWith("@/")) {
    return normalizePath(`apps/web/src/${source.slice("@/".length)}`);
  }

  if (source.startsWith("#lib/")) {
    return normalizePath(`apps/web/src/lib/${source.slice("#lib/".length)}`);
  }

  if (source.startsWith("@lib/")) {
    return normalizePath(`apps/web/src/lib/${source.slice("@lib/".length)}`);
  }

  if (source.startsWith("$lib/")) {
    return normalizePath(`apps/web/src/lib/${source.slice("$lib/".length)}`);
  }

  if (source.startsWith(".")) {
    return resolveLocal(fromFile, source);
  }

  return null;
};

const fileStem = (filePath: string) =>
  path.posix.basename(withoutExtension(filePath));

const isPublicFacade = (filePath: string) =>
  fileStem(filePath).endsWith(".public");

const isContract = (filePath: string) =>
  fileStem(filePath).endsWith(".contract");

const isClientEntry = (filePath: string) =>
  fileStem(filePath).endsWith(".client");

const coreTarget = (resolved: string) => {
  const groups = MODULE_PATH.exec(resolved)?.groups;
  const moduleName = groups?.["moduleName"];
  const rest = groups?.["rest"];

  if (moduleName === undefined || rest === undefined) {
    return null;
  }

  return { moduleName, rest };
};

const importsAnotherModuleInternal = (
  originModule: string | null,
  resolved: string
) => {
  const target = coreTarget(resolved);

  if (target === null) {
    return false;
  }

  if (originModule !== null && target.moduleName === originModule) {
    return false;
  }

  return !isPublicFacade(resolved);
};

const moduleBoundary = (file: FileInfo) => {
  const origin = coreTarget(file.path);
  const originModule = origin?.moduleName ?? null;

  for (const sourceImport of parseImports(file.content)) {
    const resolved = resolveImportPath(file.path, sourceImport.source);

    if (resolved === null) {
      continue;
    }

    const stem = withoutExtension(resolved);

    if (
      originModule !== null &&
      (stem === "packages/core/src/layers" ||
        stem === "packages/core/src/index")
    ) {
      return false;
    }

    if (importsAnotherModuleInternal(originModule, resolved)) {
      return false;
    }
  }

  return true;
};

const webCoreBoundary = (file: FileInfo) => {
  for (const sourceImport of parseImports(file.content)) {
    const { source } = sourceImport;

    if (source.startsWith("@core/modules/")) {
      return false;
    }

    if (/^@catalyst-v2\/core\/.*\/modules\//u.test(source)) {
      return false;
    }

    const resolved = resolveImportPath(file.path, source);

    if (
      resolved === null ||
      !resolved.startsWith("packages/core/src/modules/")
    ) {
      continue;
    }

    if (
      !isPublicFacade(resolved) &&
      !isContract(resolved) &&
      !isClientEntry(resolved)
    ) {
      return false;
    }
  }

  return true;
};

const webOrmBoundary = (file: FileInfo) => {
  const forbiddenPrefixes = [
    "@catalyst-v2/db",
    "@db/",
    "@prisma/",
  ];

  if (/\bdb\.orm\b/u.test(file.content)) {
    return false;
  }

  return parseImports(file.content).every(({ source, typeOnly }) => {
    if (typeOnly) {
      return true;
    }

    if (
      forbiddenPrefixes.some(
        (prefix) =>
          source === prefix ||
          (source.startsWith(prefix) && source[prefix.length] === "/")
      )
    ) {
      return false;
    }

    const resolved = resolveImportPath(file.path, source);

    return resolved === null || !resolved.startsWith("packages/db/");
  });
};

const isServerOnlyWebPath = (filePath: string) => {
  const normalized = normalizePath(filePath);
  const fileName = path.posix.basename(normalized);

  return (
    normalized.includes("/lib/server/") ||
    normalized === "apps/web/src/services.ts" ||
    normalized === "apps/web/src/context.ts" ||
    fileName.endsWith(".server.ts") ||
    fileName.endsWith(".remote.ts") ||
    fileName === "+server.ts" ||
    fileName === "+page.server.ts" ||
    fileName === "+layout.server.ts"
  );
};

const isServerPackageSource = (source: string) => {
  if (source.startsWith("node:")) {
    return true;
  }

  if (
    source === "@catalyst-v2/db" ||
    source.startsWith("@catalyst-v2/db/") ||
    source.startsWith("@db/") ||
    source.startsWith("@prisma/")
  ) {
    return true;
  }

  if (source === "@catalyst-v2/auth") {
    return true;
  }

  if (
    source.startsWith("@catalyst-v2/auth/") &&
    source !== "@catalyst-v2/auth/password-policy"
  ) {
    return true;
  }

  if (source.startsWith("@auth/") && source !== "@auth/password-policy") {
    return true;
  }

  return (
    source.startsWith("$app/server") ||
    source === "$env/dynamic/private" ||
    source === "$env/static/private"
  );
};

const isBrowserCoreValueImport = (fromFile: string, source: string) => {
  if (source.startsWith("@catalyst-v2/core")) {
    return !/^@catalyst-v2\/core\/[^/]+-client$/u.test(source);
  }

  if (source.startsWith("@core/")) {
    const resolved = resolveImportPath(fromFile, source);

    return resolved === null || !isClientEntry(resolved);
  }

  const resolved = resolveImportPath(fromFile, source);

  if (resolved !== null && resolved.startsWith("packages/core/src/modules/")) {
    return !isClientEntry(resolved);
  }

  return false;
};

const isForbiddenBrowserImport = (
  file: FileInfo,
  sourceImport: SourceImport
) => {
  if (sourceImport.typeOnly) {
    return false;
  }

  const { source } = sourceImport;

  if (isServerPackageSource(source)) {
    return true;
  }

  const resolved = resolveImportPath(file.path, source);

  if (resolved !== null && isServerOnlyWebPath(resolved)) {
    return true;
  }

  return isBrowserCoreValueImport(file.path, source);
};

const browserBoundary = (file: FileInfo) => {
  if (isServerOnlyWebPath(file.path)) {
    return true;
  }

  return parseImports(file.content).every(
    (sourceImport) => !isForbiddenBrowserImport(file, sourceImport)
  );
};

const CLEAN = { details: "", violations: [] };

const checkRule = async (rule: Checkable) => {
  const violations = await rule.check();

  return {
    details: violations
      .map((violation) => JSON.stringify(violation))
      .join("\n"),
    violations,
  };
};

const domainFiles = () =>
  projectFiles(ARCH_TSCONFIG).inFolder(
    "packages/core/src/modules/*/domain/**",
    TESTS
  );

const applicationFiles = () =>
  projectFiles(ARCH_TSCONFIG).inFolder(
    "packages/core/src/modules/*/application/**",
    TESTS
  );

const modulesRoot = "packages/core/src/modules";

const moduleNames = () =>
  readdirSync(modulesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .toSorted();

describe("core module shape", () => {
  it("keeps every module on the six-layer slice layout", () => {
    const names = moduleNames();
    expect(names.length).toBeGreaterThan(0);

    for (const moduleName of names) {
      for (const layer of ["domain", "application", "persistence"]) {
        expect(
          existsSync(path.join(modulesRoot, moduleName, layer))
        ).toBeTruthy();
      }

      for (const file of [
        `${moduleName}.public.ts`,
        `${moduleName}.layer.ts`,
      ]) {
        expect(
          existsSync(path.join(modulesRoot, moduleName, file))
        ).toBeTruthy();
      }
    }
  });
});

describe("architecture rules", () => {
  beforeAll(async () => {
    await projectFiles(ARCH_TSCONFIG)
      .inFolder("packages/core/src/**")
      .should()
      .beInFolder("packages/core/src/**")
      .check();
  }, 60_000);

  it("keeps packages free of dependency cycles", async () => {
    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("packages/**", {
            except: ["**/generated/**", "**/*.test.ts", "**/test/**"],
          })
          .should()
          .haveNoCycles()
          .because("vertical slices and packages must stay acyclic")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps the web app free of dependency cycles", async () => {
    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("apps/web/src/**")
          .should()
          .haveNoCycles()
          .because("server transport modules must stay acyclic")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps domain rules free of use cases and adapters", async () => {
    await expect(
      checkRule(
        domainFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("packages/core/src/modules/*/application/**")
          .because("domain rules never call application use cases")
      )
    ).resolves.toStrictEqual(CLEAN);

    await expect(
      checkRule(
        domainFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("packages/core/src/modules/*/persistence/**")
          .because("domain rules never depend on persistence adapters")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps domain free of infrastructure", async () => {
    await expect(
      checkRule(
        domainFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("packages/db/**")
          .because("domain rules use no Prisma or database access")
      )
    ).resolves.toStrictEqual(CLEAN);

    await expect(
      checkRule(
        domainFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("packages/auth/**")
          .because("domain rules use no authentication infrastructure")
      )
    ).resolves.toStrictEqual(CLEAN);

    await expect(
      checkRule(
        domainFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("apps/web/**")
          .because("domain rules never reach the web presentation")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps application use cases free of persistence adapters", async () => {
    await expect(
      checkRule(
        applicationFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("packages/core/src/modules/*/persistence/**")
          .because("use cases depend on ports, not concrete adapters")
      )
    ).resolves.toStrictEqual(CLEAN);

    await expect(
      checkRule(
        applicationFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("packages/db/**")
          .because("use cases never use Prisma or database clients")
      )
    ).resolves.toStrictEqual(CLEAN);

    await expect(
      checkRule(
        applicationFiles()
          .shouldNot()
          .dependOnFiles()
          .inFolder("apps/web/**")
          .because("use cases never depend on web transport")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps persistence free of web transport", async () => {
    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("packages/core/src/modules/*/persistence/**", TESTS)
          .shouldNot()
          .dependOnFiles()
          .inFolder("apps/web/**")
          .because("persistence adapters never depend on the web app")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps package dependencies one-way", async () => {
    const packages = [
      ["packages/db/src/**", "packages/core/src/**"],
      ["packages/db/src/**", "packages/auth/src/**"],
      ["packages/db/src/**", "apps/web/**"],
      ["packages/auth/src/**", "packages/core/src/**"],
      ["packages/auth/src/**", "apps/web/**"],
      ["packages/core/src/**", "apps/web/**"],
    ] as const;

    await Promise.all(
      packages.map(async ([origin, target]) => {
        await expect(
          checkRule(
            projectFiles(ARCH_TSCONFIG)
              .inFolder(origin)
              .shouldNot()
              .dependOnFiles()
              .inFolder(target)
              .because(`${origin} must not depend on ${target}`)
          )
        ).resolves.toStrictEqual(CLEAN);
      })
    );
  });

  it("exposes core modules only through their public facades", async () => {
    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("packages/core/src/modules/**", TESTS)
          .should()
          .adhereTo(
            moduleBoundary,
            "Import another core module only through its *.public.ts facade."
          )
          .because("a module exposes only its public facade to other modules")
      )
    ).resolves.toStrictEqual(CLEAN);

    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("packages/core/src/shared/**", TESTS)
          .should()
          .adhereTo(
            moduleBoundary,
            "Import a core module from shared code only through its *.public.ts facade."
          )
          .because("shared code uses the same module facades as feature code")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps web transport on core package entry points", async () => {
    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("apps/web/src/**", TESTS)
          .should()
          .adhereTo(
            webCoreBoundary,
            "Import core modules only through public, contract, or client entry points."
          )
          .because(
            "web transport uses the package entry points, not module internals"
          )
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps web transport off the Prisma ORM", async () => {
    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("apps/web/src/**", TESTS)
          .should()
          .adhereTo(
            webOrmBoundary,
            "Import database services through @catalyst-v2/core and call core facades, never Prisma or db.orm."
          )
          .because("web transport calls core facades instead of the ORM")
      )
    ).resolves.toStrictEqual(CLEAN);
  });

  it("keeps browser code off server-only modules", async () => {
    await expect(
      checkRule(
        projectFiles(ARCH_TSCONFIG)
          .inFolder("apps/web/src/**", TESTS)
          .should()
          .adhereTo(
            browserBoundary,
            "Browser code must not value-import server code, database packages, or core server facades."
          )
          .because(
            "client code uses core client entries and type-only server imports"
          )
      )
    ).resolves.toStrictEqual(CLEAN);
  });
});
