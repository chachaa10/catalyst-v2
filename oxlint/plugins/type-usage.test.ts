import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, expect, it, test } from "vite-plus/test";

import typeUsage from "./type-usage.js";

RuleTester.describe = (name, run) => {
  describe(name, () => {
    run();
  });
};

RuleTester.it = (name, run) => {
  test(name, () => {
    run();
  });
};

const tester = new RuleTester({
  cwd: process.cwd(),
  languageOptions: { parserOptions: { lang: "ts" } },
});

const webFile = "/repo/apps/web/src/lib/features/student/types.ts";
const coreFile = "/repo/packages/core/src/modules/students/domain/profile.ts";

const actorSource = readFileSync(
  path.join(process.cwd(), "packages/core/src/shared/actor.ts"),
  "utf-8"
);

const actorBody =
  /export interface Actor \{(?<body>[\s\S]*?)\}/u.exec(actorSource)?.groups
    ?.body ?? "";

const actorInline = `{${actorBody.replaceAll(/\s+/gu, " ").trim()}}`;

const actorImport =
  "import type { Actor } from '@catalyst-v2/core/shared/actor';";

const fixtureImport = (name) =>
  `import type { ${name} } from '@type-usage-fixture/core-shapes';`;

tester.run(
  "no-duplicate-type-shape",
  typeUsage.rules["no-duplicate-type-shape"],
  {
    valid: [
      {
        code: "interface A { id: string; name: string; } type B = Pick<A, 'id'>;",
        filename: coreFile,
      },
      {
        code: "interface A<T> { value: T; id: string; } interface B<T> { value: T; id: string; }",
        filename: coreFile,
      },
      {
        code: "interface A { id: string; } interface B { id: string; }",
        filename: coreFile,
      },
      {
        code: "interface A { id: string; name: string; } interface B { id: number; name: string; }",
        filename: coreFile,
      },
      {
        code: "interface A { id: string; name: string; } interface B { id?: string; name: string; }",
        filename: coreFile,
      },
      {
        code: "interface A { id: string; name: string; } interface B { readonly id: string; name: string; }",
        filename: coreFile,
      },
    ],
    invalid: [
      {
        code: "interface A { id: string; name: string; } interface B { name: string; id: string; }",
        filename: coreFile,
        errors: [{ messageId: "duplicate" }],
      },
      {
        code: "type A = { id: string; name: string; }; type B = { id: string; name: string; };",
        filename: coreFile,
        errors: [{ messageId: "duplicate" }],
      },
      {
        code: "interface A { id: string; name: string; } const read = (value: { name: string; id: string }) => value;",
        filename: coreFile,
        errors: [{ messageId: "inline" }],
      },
    ],
  }
);

tester.run("derive-core-types", typeUsage.rules["derive-core-types"], {
  valid: [
    {
      code: `${actorImport} export type WebActor = Pick<Actor, 'userId'>;`,
      filename: webFile,
    },
    {
      code: "export interface Local { id: string; name: string; }",
      filename: webFile,
    },
    {
      code: `${fixtureImport("AliasArray")} export interface Local { active: boolean; id: string; }`,
      filename: webFile,
    },
    {
      code: `${fixtureImport("AliasNullable")} export interface Local { active: boolean; id: string; }`,
      filename: webFile,
    },
    {
      code: `${fixtureImport("Intersection")} export interface Local { a: string; b: number; }`,
      filename: webFile,
    },
    {
      code: `${fixtureImport("ExtendsBase")} export interface Local { extra: number; }`,
      filename: webFile,
    },
    {
      code: `${fixtureImport("ChildOfOneMember")} export interface Local { a: string; b: number; }`,
      filename: webFile,
    },
    {
      code: `${fixtureImport("MixedBases")} export interface Local { id: string; a: string; b: number; }`,
      filename: webFile,
    },
    {
      code: `${fixtureImport("WithGenericBase")} export interface Local { a: string; b: number; }`,
      filename: webFile,
    },
  ],
  invalid: [
    {
      code: `${fixtureImport("ChildOfOneMember")} export interface Local { id: string; a: string; b: number; }`,
      filename: webFile,
      errors: [{ messageId: "derive" }],
    },
    {
      code: `${fixtureImport("ExtendsBase")} export interface Local { active: boolean; id: string; extra: number; }`,
      filename: webFile,
      errors: [{ messageId: "derive" }],
    },
    {
      code: `${fixtureImport("WithComments")} export interface Local { id: string; name: string; }`,
      filename: webFile,
      errors: [{ messageId: "derive" }],
    },
    {
      code: `${actorImport} export interface WebActor {${actorBody}}`,
      filename: webFile,
      errors: [{ messageId: "derive" }],
    },
    {
      code: `${actorImport} export const map = (value: ${actorInline}) => value;`,
      filename: webFile,
      errors: [{ messageId: "deriveInline" }],
    },
  ],
});

const autofixCases = [
  {
    code: "const values: string[] = ['a', 'b'];",
    output: "const values = ['a', 'b'];",
    name: "values",
  },
  {
    code: "let values: string[] = ['a'];",
    output: "let values = ['a'];",
    name: "values",
  },
  {
    code: "const fact: { id: string; count: number } = { id: 'a', count: 1 };",
    output: "const fact = { id: 'a', count: 1 };",
    name: "fact",
  },
];

tester.run(
  "prefer-inferred-variable-type",
  typeUsage.rules["prefer-inferred-variable-type"],
  {
    valid: [
      { code: "const names: string[] = [];", filename: coreFile },
      { code: "const name: string | null = getValue();", filename: coreFile },
      { code: "export const name: string = 'a';", filename: coreFile },
      { code: "const values: number[] = [1, count];", filename: coreFile },
      { code: "const values: string[] = [first ?? ''];", filename: coreFile },
      {
        code: "const fact: { id: string } = { id: value };",
        filename: coreFile,
      },
      {
        code: "const fact: { readonly id: string } = { id: 'a' };",
        filename: coreFile,
      },
      {
        code: "const fact: { id?: string } = { id: 'a' };",
        filename: coreFile,
      },
      { code: "const name: string = 'a';", filename: coreFile },
      { code: "const count: number = 1;", filename: coreFile },
      { code: 'const role: "admin" = "admin";', filename: coreFile },
      {
        code: 'const status: "pending" | "approved" = "pending";',
        filename: coreFile,
      },
      {
        code: 'let status: string = "pending"; status = "approved";',
        filename: coreFile,
      },
      { code: "const { name }: { name: string } = user;", filename: coreFile },
      {
        code: 'const roles: ("admin" | "user")[] = ["admin"];',
        filename: coreFile,
      },
      {
        code: 'const user: { role: "admin" } = { role: "admin" };',
        filename: coreFile,
      },
      { code: 'const ids: (string | number)[] = ["a"];', filename: coreFile },
      {
        code: 'const pair: [string, string] = ["a", "b"];',
        filename: coreFile,
      },
      {
        code: 'const fact: { id: string | null } = { id: "a" };',
        filename: coreFile,
      },
      {
        code: 'const values: string[] = ["a"]; export { values };',
        filename: coreFile,
      },
      {
        code: "const values: string[] = [.5];",
        filename: coreFile,
      },
      {
        code: "const fact: { value: string } = { value: .5 };",
        filename: coreFile,
      },
    ],
    invalid: autofixCases.map(({ code, output }) => ({
      code,
      output,
      filename: coreFile,
      errors: [{ messageId: "redundant" }],
    })),
  }
);

const strictEqualHelper =
  "type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;";

const typecheckSource = (code) => {
  const directory = mkdtempSync(path.join(tmpdir(), "type-usage-"));
  const file = path.join(directory, "probe.ts");

  try {
    writeFileSync(file, code, "utf-8");

    return spawnSync(
      "bunx",
      ["tsc", "--ignoreConfig", "--noEmit", "--strict", file],
      {
        encoding: "utf-8",
      }
    );
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
};

describe("prefer-inferred-variable-type autofix", () => {
  it("preserves inferred types", () => {
    const lines = [strictEqualHelper];

    for (const [index, { code, output, name }] of autofixCases.entries()) {
      const annotated = code.replaceAll(name, `annotated${index}`);
      const fixed = output.replaceAll(name, `fixed${index}`);

      lines.push(
        annotated,
        fixed,
        `const proof${index}: Equal<typeof fixed${index}, typeof annotated${index}> = true;`
      );
    }

    const result = typecheckSource(lines.join("\n"));

    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).toBe("");
  });

  it("detects readonly differences", () => {
    const result = typecheckSource(
      [
        strictEqualHelper,
        'const annotated: { readonly id: string } = { id: "a" };',
        'const fixed = { id: "a" };',
        "const proof: Equal<typeof fixed, typeof annotated> = true;",
      ].join("\n")
    );

    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("TS2322");
  });
});

const probeMember = (key, keyword) => ({
  type: "TSPropertySignature",
  computed: false,
  optional: false,
  readonly: false,
  key: { type: "Identifier", name: key },
  typeAnnotation: { typeAnnotation: { type: keyword } },
});

const runDeriveProbe = () => {
  const reports = [];

  const visitors = typeUsage.rules["derive-core-types"].create({
    physicalFilename: webFile,
    report: (report) => reports.push(report),
    sourceCode: {
      getText: (node) =>
        node.type === "TSStringKeyword" ? "string" : "number",
    },
  });

  visitors.ImportDeclaration({
    source: { value: "@type-usage-fixture/__cache-probe" },
    specifiers: [
      {
        imported: { type: "Identifier", name: "Probe" },
        local: { name: "Probe" },
        type: "ImportSpecifier",
      },
    ],
  });

  visitors.TSTypeAliasDeclaration({
    id: { name: "Local" },
    typeParameters: null,
    typeAnnotation: {
      type: "TSTypeLiteral",
      members: [
        probeMember("a", "TSStringKeyword"),
        probeMember("b", "TSNumberKeyword"),
      ],
    },
  });

  return reports;
};

describe("core type cache", () => {
  it("refreshes when file content changes", () => {
    const fixture = path.join(
      process.cwd(),
      "oxlint/plugins/fixtures/__cache-probe.ts"
    );

    const timestamp = new Date(0);

    try {
      writeFileSync(
        fixture,
        "export interface Probe { a: string; b: number; }\n",
        "utf-8"
      );
      utimesSync(fixture, timestamp, timestamp);
      expect(runDeriveProbe()).toHaveLength(1);

      writeFileSync(
        fixture,
        "export interface Probe { a: string; c: string; }\n",
        "utf-8"
      );
      utimesSync(fixture, timestamp, timestamp);
      expect(runDeriveProbe()).toHaveLength(0);
    } finally {
      rmSync(fixture, { force: true });
    }
  });
});
