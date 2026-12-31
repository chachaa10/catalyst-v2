import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Readable } from "node:stream";

import { Data, Effect } from "effect";

const root = path.resolve(import.meta.dirname, "..");

const readStream = async (stream: Readable) => {
  stream.setEncoding("utf-8");

  let text = "";

  for await (const chunk of stream) {
    text += String(chunk);
  }

  return text;
};

class CoverageFailure extends Data.TaggedError("CoverageFailure")<{
  readonly message: string;
}> {}

const assert = (condition: boolean, message: string) =>
  condition ? Effect.void : Effect.fail(new CoverageFailure({ message }));

const listTests = (env: Record<string, string>) =>
  Effect.tryPromise({
    catch: (cause) =>
      new CoverageFailure({
        message: `Could not list Playwright tests: ${String(cause)}`,
      }),
    try: async () => {
      const child = spawn("bunx", ["playwright", "test", "--list"], {
        cwd: root,
        env: { ...process.env, ...env },
        stdio: ["ignore", "pipe", "pipe"],
      });

      const [stdout, stderr] = await Promise.all([
        readStream(child.stdout),
        readStream(child.stderr),
      ]);

      if (!stdout.includes("Total:")) {
        throw new Error(`Playwright test listing failed: ${stderr}`);
      }

      return stdout;
    },
  });

interface ListedTest {
  readonly file: string;
  readonly project: string;
  readonly title: string;
}

const testLine =
  /^\s*\[(?<project>[^\]]+)\] › (?<file>[^:]+):\d+:\d+ › (?<title>.+)$/u;

const totalLine = /^Total: (?<count>\d+) tests in (?<files>\d+) files$/u;

const parseList = (output: string) => {
  const tests: ListedTest[] = [];
  let total = 0;

  for (const line of output.split("\n")) {
    const match = testLine.exec(line);

    if (match?.groups !== undefined) {
      tests.push({
        file: match.groups["file"] ?? "",
        project: match.groups["project"] ?? "",
        title: match.groups["title"] ?? "",
      });
    }

    const summary = totalLine.exec(line);

    if (summary?.groups !== undefined) {
      total = Number(summary.groups["count"] ?? "0");
    }
  }

  return { tests, total };
};

const walk = (directory: string) => {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }

  return files;
};

const integrationFiles = () =>
  [
    ...walk(path.join(root, "apps", "web")),
    ...walk(path.join(root, "packages")),
  ].flatMap((file) =>
    file.endsWith(".integration.test.ts")
      ? [path.relative(root, file).replaceAll("\\", "/")]
      : []
  );

const configuredMockedFiles = () => {
  const text = readFileSync(path.join(root, "vitest.config.ts"), "utf-8");

  const block = /const mockedIntegrationTests = \[(?<body>[\s\S]*?)\];/u.exec(
    text
  )?.groups?.["body"];

  if (block === undefined) {
    return [];
  }

  return [...block.matchAll(/"(?<file>[^"]+)"/gu)].flatMap((match) => {
    const file = match.groups?.["file"] ?? "";

    return file.length > 0 ? [file] : [];
  });
};

const mockedFiles = () =>
  integrationFiles().filter((file) =>
    /vi\.(?:mock|hoisted|doMock|spyOn)\s*(?:<[^>]*>)?\s*\(/u.test(
      readFileSync(path.join(root, file), "utf-8")
    )
  );

const requiredCrossRoleSpecs = [
  "authority.e2e.spec.ts",
  "auth-roles.e2e.spec.ts",
  "external-host.e2e.spec.ts",
  "verification-queue.e2e.spec.ts",
  "representative-vacancy.e2e.spec.ts",
  "posting-takedown.e2e.spec.ts",
  "evidence.e2e.spec.ts",
];

const rolePatterns: readonly (readonly [string, RegExp])[] = [
  ["admin", /\badmin\b/iu],
  ["adviser", /\badvis(?:er|or)\b/iu],
  ["auditor", /\bauditor\b/iu],
  ["company representative", /\b(?:representative|employer)\b/iu],
  ["student", /\bstudent\b/iu],
  [
    "anonymous and denied access",
    /\b(?:anonymous|denied|redirect to login)\b/iu,
  ],
];

const program = Effect.gen(function* program() {
  const [fullOutput, appOutput, credentialsOutput] = yield* Effect.all(
    [
      listTests({}),
      listTests({ E2E_CREDENTIAL_TESTS: "off" }),
      listTests({ E2E_CREDENTIAL_TESTS: "only" }),
    ],
    { concurrency: 3 }
  );

  const full = parseList(fullOutput);
  const app = parseList(appOutput);
  const credentials = parseList(credentialsOutput);

  yield* assert(
    app.tests.length + credentials.tests.length === full.total,
    `Role shards and credential project cover ${app.tests.length + credentials.tests.length} tests, but the full suite has ${full.total}.`
  );

  yield* assert(
    app.tests.every((test) => test.project === "app"),
    "Role shards must run only the app project."
  );

  yield* assert(
    credentials.tests.every((test) => test.project === "admin-credential"),
    "The credential project must run only admin-credential tests."
  );

  const keys = new Set(
    [...app.tests, ...credentials.tests].map(
      (test) => `${test.project}|${test.file}|${test.title}`
    )
  );

  yield* assert(
    keys.size === app.tests.length + credentials.tests.length,
    "A browser test is listed more than once across projects."
  );

  const tagged = full.tests.filter((test) =>
    /@admin-credential/u.test(test.title)
  );

  yield* assert(
    tagged.length > 0 &&
      tagged.every((test) =>
        credentials.tests.some(
          (credential) =>
            credential.file === test.file && credential.title === test.title
        )
      ),
    "Every @admin-credential test must run in the credential project."
  );

  yield* assert(
    app.tests.every((test) => !/@admin-credential/u.test(test.title)),
    "Role shards must not run @admin-credential tests."
  );

  const allText = [...app.tests, ...credentials.tests]
    .map((test) => `${test.file} ${test.title}`)
    .join("\n");

  for (const [role, pattern] of rolePatterns) {
    yield* assert(pattern.test(allText), `No browser test covers ${role}.`);
  }

  const allFiles = new Set(
    [...app.tests, ...credentials.tests].map((test) => test.file)
  );

  for (const file of requiredCrossRoleSpecs) {
    yield* assert(allFiles.has(file), `Missing cross-role spec: ${file}`);
  }

  const expectedMocked = mockedFiles().toSorted();
  const isolated = configuredMockedFiles().toSorted();

  yield* assert(
    expectedMocked.join("\n") === isolated.join("\n"),
    "Integration tests that use module mocks must be listed in mockedIntegrationTests in vitest.config.ts so isolation stays on for them."
  );

  yield* Effect.log(
    `Role coverage: ${app.tests.length} role tests, ${credentials.tests.length} credential tests, ${rolePatterns.length} role areas, ${requiredCrossRoleSpecs.length} cross-role specs, ${expectedMocked.length} isolated mock suites.`
  );
});

await Effect.runPromise(program);
