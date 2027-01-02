import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

import {
  authorize,
  deactivateAccount,
  getActor,
  inviteStaff,
} from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import {
  adminNoticeTemplates,
  renderNoticeBody,
  studentNoticeRecordPath,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { error, isHttpError } from "@sveltejs/kit";
import type { Effect } from "effect";
import { createRequestLogger } from "evlog";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

import { testTracing } from "#lib/server/test/tracing.ts";

import { or } from "../orm-client";
import { testDatabaseUrl } from "./env";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

type ServerRun = <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;

interface Harness {
  db: Database | undefined;
  run: ServerRun | undefined;
}

interface MailMessage {
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

const harness = vi.hoisted<Harness>(() => ({
  db: undefined,
  run: undefined,
}));

const mailState = vi.hoisted<{ sent: MailMessage[] }>(() => ({
  sent: [],
}));

const authState = vi.hoisted<{ userId: string | undefined }>(() => ({
  userId: undefined,
}));

const specs = vi.hoisted(() => ({
  adminServer: "#lib/server/admin.server.ts",
  effectResult: "#lib/server/effect-result.server.ts",
  env: "@/env.server",
  fileStorage: "#lib/server/file-storage.server.ts",
  mail: "#lib/mail.server.ts",
  services: "@/services",
}));

vi.mock(import(specs.services), () => ({
  auth: {
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        const userId = headers.get("x-test-user-id") ?? authState.userId;
        const { db } = harness;

        if (userId === undefined || db === undefined) {
          return null;
        }

        const user = await db.orm.public.User.where({
          id: BigInt(userId),
        }).first();

        if (user === null) {
          return null;
        }

        return {
          user: {
            email: user.email,
            emailVerified: user.emailVerified,
            id: String(user.id),
            name: user.name,
            role: user.role,
          },
        };
      },
      updateUser: async ({
        body,
        headers,
      }: {
        body: { name?: string };
        headers: Headers;
      }) => {
        const userId = headers.get("x-test-user-id") ?? authState.userId;
        const { db } = harness;

        if (
          userId === undefined ||
          db === undefined ||
          body.name === undefined
        ) {
          return { status: false };
        }

        await db.orm.public.User.where({ id: BigInt(userId) }).updateFirst({
          name: body.name,
        });

        return { status: true };
      },
    },
  },
  get db() {
    if (harness.db === undefined) {
      throw new Error("Database harness is not configured");
    }

    return harness.db;
  },
}));

vi.mock(import(specs.adminServer), () => ({
  requireAdmin: async (headers: Headers) => {
    const userId = headers.get("x-test-user-id") ?? authState.userId;
    const { db } = harness;
    const { run } = harness;

    if (userId === undefined || db === undefined || run === undefined) {
      error(401, "Unauthorized");
    }

    const user = await db.orm.public.User.where({ id: BigInt(userId) }).first();

    if (user === null || !user.emailVerified) {
      error(401, "Unauthorized");
    }

    const actor = await run(getActor({ userId: String(user.id) }));

    if (actor === null || actor.role !== "admin") {
      error(403, "Forbidden");
    }

    return { actor, user: { email: user.email, name: user.name } };
  },
}));

vi.mock(import(specs.env), () => ({
  ENV: {
    BETTER_AUTH_SECRET: "identity-boundaries-test-secret-000000000001",
    BETTER_AUTH_URL: "https://catalyst.example.test",
  },
}));

vi.mock(import(specs.effectResult), () => ({
  runServerEffect: async <A, E>(effect: Effect.Effect<A, E, AppServices>) => {
    const { run } = harness;

    if (run === undefined) {
      throw new Error("Server effect harness is not configured");
    }

    try {
      return { ok: true as const, value: await run(effect) };
    } catch (error_) {
      return { error: error_, ok: false as const };
    }
  },
}));

vi.mock(import(specs.fileStorage), async () => {
  const { Effect } = await import("effect");

  return {
    readStoredFile: (key: string) =>
      Effect.succeed({
        body: `stored:${key}`,
        httpEtag: '"test-etag"',
        size: `stored:${key}`.length,
      }),
  };
});

vi.mock(import(specs.mail), () => ({
  MailError: class MailError extends Error {
    readonly code = "test_mail";
    readonly retryable = false;

    constructor() {
      super();
      this.name = "MailError";
    }
  },
  classifyMailError: () => "transient" as const,
  sendMail: async (message: MailMessage) => {
    mailState.sent.push(message);
    await Promise.resolve();
  },
}));

const adminProfileRoute =
  await import("@/routes/(admin)/admin/settings/profile/+page.server.ts");

const adviserProfileRoute =
  await import("@/routes/(adviser)/adviser/profile/+page.server.ts");

const auditorProfileRoute =
  await import("@/routes/(auditor)/auditor/profile/+page.server.ts");

const representativeProfileRoute =
  await import("@/routes/(company-representative)/company-representative/profile/+page.server.ts");

const studentProfileRoute =
  await import("@/routes/(student)/student/profile/+page.server.ts");

const { authorizeFileDownload } =
  await import("@/lib/server/file-download-access.server.ts");

const { signFileDownloadGrant } =
  await import("@/lib/server/file-download-token.server.ts");

const { deliverInvitation } =
  await import("@/lib/server/invitation-delivery.server.ts");

const { exportStudentOjtRecords } =
  await import("@/lib/server/student/records/export.server.ts");

const filesRoute = await import("@/routes/files/[token]/+server.ts");

const exportRoute =
  await import("@/routes/(student)/student/records/[placement]/export/+server.ts");

const secret = "identity-boundaries-test-secret-000000000001";

const withHarness = async (
  body: (input: { db: Database; run: ServerRun }) => Promise<void>
) => {
  await withTestDatabase(
    async ({ db, run }) => {
      harness.db = db;
      harness.run = run;

      try {
        await body({ db, run });
      } finally {
        harness.db = undefined;
        harness.run = undefined;
      }
    },
    { isolation: "truncate" }
  );
};

const createUser = async (
  db: Database,
  institutionId: string,
  input: {
    emailVerified?: boolean;
    role:
      | "admin"
      | "adviser"
      | "auditor"
      | "company_representative"
      | "student";
    slug: string;
  }
) =>
  await db.orm.public.User.create({
    email: `${input.slug}@test.local`,
    emailVerified: input.emailVerified ?? true,
    givenName: "Boundary",
    institutionId: BigInt(institutionId),
    name: `${input.slug} user`,
    role: input.role,
    slug: input.slug,
    status: "active",
    surname: "User",
  });

const routeSession = (
  userId: string,
  emailVerified = true,
  details?: { email: string; name: string }
) => {
  const timestamp = new Date("2030-01-01T00:00:00.000Z");

  const session: NonNullable<App.Locals["session"]> = {
    session: {
      createdAt: timestamp,
      expiresAt: timestamp,
      id: `session-${userId}`,
      token: `token-${userId}`,
      updatedAt: timestamp,
      userId,
    },
    user: {
      createdAt: timestamp,
      email: details?.email ?? `user-${userId}@test.local`,
      emailVerified,
      id: userId,
      mustChangePassword: false,
      name: details?.name ?? `Boundary user ${userId}`,
      status: "active",
      twoFactorEnabled: false,
      updatedAt: timestamp,
    },
  };

  return session;
};

type TestRouteId =
  | "/(admin)/admin/settings/profile"
  | "/(adviser)/adviser/profile"
  | "/(auditor)/auditor/profile"
  | "/(company-representative)/company-representative/profile"
  | "/(student)/student/profile"
  | "/(student)/student/records/[placement]/export"
  | "/files/[token]";

const requestEvent = <
  Params extends Record<string, string>,
  RouteId extends TestRouteId,
>(input: {
  params: Params;
  request: Request;
  routeId: RouteId;
  session: App.Locals["session"];
  url: URL;
}) => ({
  cookies: {
    delete() {},
    get: () => "",
    getAll: () => [],
    parse: () => ({ name: "", value: "" }),
    set() {},
    serialize: () => "",
  },
  fetch: globalThis.fetch,
  getClientAddress: () => "127.0.0.1",
  isDataRequest: false,
  isRemoteRequest: false,
  isSubRequest: false,
  locals: { log: createRequestLogger(), session: input.session },
  params: input.params,
  platform: undefined,
  request: input.request,
  route: { id: input.routeId },
  setHeaders() {},
  tracing: testTracing,
  url: input.url,
});

const serverLoadEvent = <RouteId extends TestRouteId, ParentData>(input: {
  parent: () => Promise<ParentData>;
  routeId: RouteId;
  session: App.Locals["session"];
  url: URL;
}) => ({
  ...requestEvent({
    params: {},
    request: new Request(input.url),
    routeId: input.routeId,
    session: input.session,
    url: input.url,
  }),
  depends() {},
  parent: input.parent,
  untrack: <T>(fn: () => T) => fn(),
});

const filesEvent = (token: string, session: App.Locals["session"]) => {
  const url = new URL(`http://localhost/files/${token}`);

  return requestEvent({
    params: { token },
    request: new Request(url),
    routeId: "/files/[token]",
    session,
    url,
  });
};

const exportEvent = (placement: string, session: App.Locals["session"]) => {
  const url = new URL(
    `http://localhost/student/records/${placement}/export?format=csv`
  );

  return requestEvent({
    params: { placement },
    request: new Request(url),
    routeId: "/(student)/student/records/[placement]/export",
    session,
    url,
  });
};

const outcomeOfHandler = async (call: () => Response | Promise<Response>) => {
  try {
    const response = await call();

    return {
      body: await response.text(),
      headers: response.headers,
      status: response.status,
    };
  } catch (error_) {
    if (isHttpError(error_)) {
      return { body: "", headers: null, status: error_.status };
    }

    throw error_;
  }
};

const handlerStatus = async (call: () => Response | Promise<Response>) => {
  const outcome = await outcomeOfHandler(call);

  return outcome.status;
};

const tokenFor = (
  userId: string,
  role: string,
  expiresInSeconds = 60,
  key = "test/private.pdf"
) =>
  signFileDownloadGrant(
    {
      contentType: "application/pdf",
      expiresInSeconds,
      fileName: "private.pdf",
      inline: false,
      key,
      role,
      userId,
    },
    secret
  );

const preflightScript = path.resolve(
  import.meta.dirname,
  "../../../../packages/db/scripts/preflight-identity.sql"
);

const psql = (args: readonly string[]) =>
  spawnSync("psql", [...args], { encoding: "utf-8" });

const baseFixture = `
CREATE TYPE "UserRole" AS ENUM ('admin', 'adviser', 'student', 'employer', 'company_manager');
CREATE TYPE "ParticipantRole" AS ENUM ('employer', 'company_manager', 'requester');
CREATE TABLE users (
  id bigint PRIMARY KEY,
  role "UserRole" NOT NULL,
  invitation_token_hash text
);
CREATE TABLE permission_grants (
  role "UserRole" NOT NULL,
  resource text NOT NULL,
  action text NOT NULL,
  allowed boolean NOT NULL
);
CREATE TABLE companies (
  id bigint PRIMARY KEY,
  employer_user_id bigint REFERENCES users(id),
  assigned_manager_id bigint REFERENCES users(id)
);
CREATE TABLE company_representatives (
  company_id bigint NOT NULL REFERENCES companies(id),
  user_id bigint REFERENCES users(id),
  status text NOT NULL,
  is_authorized_representative boolean NOT NULL
);
CREATE TABLE employer_claims (
  company_id bigint NOT NULL REFERENCES companies(id),
  claimant_id bigint NOT NULL REFERENCES users(id),
  status text NOT NULL
);
CREATE TABLE audit_logs (
  actor_id bigint NOT NULL REFERENCES users(id),
  actor_role text NOT NULL,
  previous_values jsonb
);
CREATE TABLE thread_participants (
  participant_role "ParticipantRole" NOT NULL
);
CREATE TABLE sessions (
  user_id bigint NOT NULL REFERENCES users(id),
  impersonated_by bigint REFERENCES users(id)
);
INSERT INTO users VALUES
  (1, 'employer', NULL),
  (2, 'company_manager', 'invitation-hash'),
  (3, 'student', NULL);
INSERT INTO permission_grants VALUES
  ('company_manager', 'review', 'read', true),
  ('employer', 'company', 'update', false);
INSERT INTO companies VALUES (7, 1, 2);
INSERT INTO company_representatives VALUES (7, 1, 'active', true);
INSERT INTO employer_claims VALUES (7, 1, 'decided');
INSERT INTO audit_logs VALUES
  (1, 'employer', '{"role":"employer"}'),
  (2, 'company_manager', '{"role":"company_manager"}');
INSERT INTO thread_participants VALUES ('employer'), ('company_manager');
INSERT INTO sessions VALUES (1, NULL), (3, 2), (3, NULL);
`;

const runFixture = async (
  extraSql: string,
  body: (result: ReturnType<typeof psql>) => void | Promise<void>
) => {
  const schema = `s_${randomUUID().replaceAll("-", "")}`;
  const url = testDatabaseUrl();

  try {
    const setup = psql([
      url,
      "-X",
      "-q",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `CREATE SCHEMA "${schema}"; SET search_path TO "${schema}"; ${baseFixture} ${extraSql}`,
    ]);

    if (setup.status !== 0) {
      throw new Error(`Fixture setup failed: ${setup.stderr}`);
    }

    const result = psql([
      url,
      "-X",
      "-q",
      "-t",
      "-A",
      "-F",
      "=",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `SET search_path TO "${schema}"`,
      "-f",
      preflightScript,
    ]);

    await body(result);
  } finally {
    psql([url, "-X", "-q", "-c", `DROP SCHEMA IF EXISTS "${schema}" CASCADE`]);
  }
};

const retiredRouteMarkers = [
  "/employer",
  "/company-manager",
  "/sign-up/employer",
  "/admin/placements",
  "/admin/reports",
  "/admin/data-requests",
];

const hasRetiredRoute = (text: string) =>
  retiredRouteMarkers.some((marker) => text.includes(marker));

describe("identity and access boundaries", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("denies direct company evidence even with a signed Auditor download grant", async () => {
    await withHarness(async ({ db }) => {
      const { institutionId } = await seedAdmin(db);

      const auditor = await createUser(db, institutionId, {
        role: "auditor",
        slug: "queue-file-auditor",
      });

      const file = await db.orm.public.File.create({
        mimeType: "application/pdf",
        originalFilename: "proof.pdf",
        scanStatus: "clean",
        sizeBytes: 1024n,
        slug: "queue-file",
        storageKey: "test/private.pdf",
        uploadedById: auditor.id,
      });

      const company = await db.orm.public.Company.create({
        address: "Test address",
        contactEmail: "host@example.org",
        contactPhone: "123",
        industry: "Technology",
        institutionId: BigInt(institutionId),
        registeredName: "Test company",
        slug: "file-company",
        source: "employer_registered",
        status: "pending_verification",
        submittedById: auditor.id,
      });

      await db.orm.public.CompanyDocument.create({
        companyId: company.id,
        documentType: "registration",
        fileId: file.id,
        slug: "queue-document",
        status: "submitted",
        versionNo: 1,
      });
      const id = String(auditor.id);
      const token = tokenFor(id, "auditor");

      await expect(
        handlerStatus(
          async () => await filesRoute.GET(filesEvent(token, routeSession(id)))
        )
      ).resolves.toBe(404);
      await expect(
        handlerStatus(
          async () => await filesRoute.HEAD(filesEvent(token, routeSession(id)))
        )
      ).resolves.toBe(404);
    });
  });

  it("allows role-bound file downloads for all five roles and rejects stale access", async () => {
    await withHarness(async ({ db, run }) => {
      const { actor: adminActor, institutionId } = await seedAdmin(db);

      const adviser = await createUser(db, institutionId, {
        role: "adviser",
        slug: "download-adviser",
      });

      const auditor = await createUser(db, institutionId, {
        role: "auditor",
        slug: "download-auditor",
      });

      const representative = await createUser(db, institutionId, {
        role: "company_representative",
        slug: "download-representative",
      });

      const student = await createUser(db, institutionId, {
        role: "student",
        slug: "download-student",
      });

      const storageKeys = {
        admin: "files/2026/12/download-admin",
        adviser: "files/2026/12/download-adviser",
        auditor: "files/2026/12/download-auditor",
        company_representative: "files/2026/12/download-representative",
        student: "files/2026/12/download-student",
      } as const;

      const createRoleFile = async (key: string, uploadedById: bigint) =>
        await db.orm.public.File.create({
          mimeType: "application/pdf",
          originalFilename: `${key}.pdf`,
          scanStatus: "clean",
          sizeBytes: 1024n,
          slug: key.replaceAll("/", "-"),
          storageKey: key,
          uploadedById,
        });

      await createRoleFile(storageKeys.admin, BigInt(adminActor.userId));
      await createRoleFile(storageKeys.auditor, auditor.id);
      await createRoleFile(storageKeys.student, student.id);
      const adviserFile = await createRoleFile(storageKeys.adviser, adviser.id);

      const representativeFile = await createRoleFile(
        storageKeys.company_representative,
        representative.id
      );

      const term = await db.orm.public.AcademicTerm.create({
        academicYear: "2026-2027",
        code: "download-term",
        endDate: "2026-12-18",
        institutionId: BigInt(institutionId),
        name: "Download term",
        semester: "first",
        slug: "download-term",
        startDate: "2026-08-16",
        status: "active",
      });

      const program = await db.orm.public.Program.create({
        abbreviation: "BSDL",
        institutionId: BigInt(institutionId),
        name: "Download Program",
        ojtStartYear: 3,
        requiredHoursDefault: 300,
        slug: "download-program",
        totalYearLevels: 4,
      });

      const section = await db.orm.public.Section.create({
        generatedName: "BSDL 3-A",
        programId: program.id,
        sectionIdentifier: "A",
        slug: "download-section",
        termId: term.id,
        yearLevel: 3,
      });

      await db.orm.public.StudentProfile.create({
        studentId: "20269999",
        userId: student.id,
      });

      await db.orm.public.Enrollment.create({
        programId: program.id,
        sectionId: section.id,
        slug: "download-enrollment",
        status: "enrolled",
        studentId: student.id,
        termId: term.id,
        yearLevel: 3,
      });

      await db.orm.public.AdviserAssignment.create({
        adviserId: adviser.id,
        assignedById: BigInt(adminActor.userId),
        programId: program.id,
        slug: "download-adviser-assignment",
        status: "active",
        termId: term.id,
      });

      const requirement = await db.orm.public.Requirement.create({
        createdById: BigInt(adminActor.userId),
        name: "Download requirement",
        scopeProgramId: program.id,
        scopeTermId: term.id,
        scopeYearLevel: 3,
        slug: "download-requirement",
        stage: "pre_deployment",
      });

      await db.orm.public.RequirementTemplate.create({
        fileId: adviserFile.id,
        requirementId: requirement.id,
        slug: "download-template",
        uploadedById: adviser.id,
        versionNo: 1,
      });

      const company = await db.orm.public.Company.create({
        address: "Download address",
        contactEmail: representative.email,
        contactPhone: "123",
        employerUserId: representative.id,
        industry: "Technology",
        institutionId: BigInt(institutionId),
        registeredName: "Download Company",
        slug: "download-company",
        source: "employer_registered",
        status: "verified",
      });

      await db.orm.public.CompanyRepresentative.create({
        companyId: company.id,
        email: representative.email,
        fullName: representative.name,
        isAuthorizedRepresentative: true,
        jobTitle: "Representative",
        slug: "download-representative-member",
        status: "active",
        userId: representative.id,
      });

      await db.orm.public.CompanyDocument.create({
        companyId: company.id,
        documentType: "registration",
        fileId: representativeFile.id,
        slug: "download-company-document",
        versionNo: 1,
      });

      const roleUsers = [
        {
          role: "admin",
          userId: adminActor.userId,
        },
        { role: "adviser", userId: String(adviser.id) },
        { role: "auditor", userId: String(auditor.id) },
        {
          role: "company_representative",
          userId: String(representative.id),
        },
        { role: "student", userId: String(student.id) },
      ] as const;

      const roleOutcomes = await Promise.all(
        roleUsers.map(async (entry) => {
          const key = storageKeys[entry.role];
          const token = tokenFor(entry.userId, entry.role, 60, key);

          const outcome = await outcomeOfHandler(
            async () =>
              await filesRoute.GET(
                filesEvent(token, routeSession(entry.userId))
              )
          );

          return { role: entry.role, status: outcome.status };
        })
      );

      expect(roleOutcomes).toStrictEqual([
        { role: "admin", status: 404 },
        { role: "adviser", status: 200 },
        { role: "auditor", status: 404 },
        { role: "company_representative", status: 200 },
        { role: "student", status: 200 },
      ]);

      const studentId = String(student.id);

      const studentToken = tokenFor(
        studentId,
        "student",
        60,
        storageKeys.student
      );

      const validStudentSession = routeSession(studentId);

      const rejectedStatuses = await Promise.all([
        handlerStatus(
          async () => await filesRoute.GET(filesEvent(studentToken, null))
        ),
        handlerStatus(
          async () => await filesRoute.HEAD(filesEvent(studentToken, null))
        ),
        handlerStatus(
          async () =>
            await filesRoute.GET(
              filesEvent(studentToken, routeSession(studentId, false))
            )
        ),
        handlerStatus(
          async () =>
            await filesRoute.GET(
              filesEvent(studentToken, routeSession(String(adviser.id)))
            )
        ),
        handlerStatus(
          async () =>
            await filesRoute.GET(
              filesEvent(tokenFor(studentId, "auditor"), validStudentSession)
            )
        ),
        handlerStatus(
          async () =>
            await filesRoute.GET(
              filesEvent(
                tokenFor(studentId, "student", -1, storageKeys.student),
                validStudentSession
              )
            )
        ),
      ]);

      expect(rejectedStatuses).toStrictEqual([404, 404, 404, 404, 404, 404]);

      const publicToken = signFileDownloadGrant(
        {
          contentType: "application/pdf",
          expiresInSeconds: 60,
          fileName: "public.pdf",
          inline: false,
          key: "test/public.pdf",
        },
        secret
      );

      const publicResponse = await outcomeOfHandler(
        async () => await filesRoute.GET(filesEvent(publicToken, null))
      );

      expect({
        body: publicResponse.body,
        cacheControl: publicResponse.headers?.get("Cache-Control"),
        status: publicResponse.status,
      }).toStrictEqual({
        body: "",
        cacheControl: undefined,
        status: 404,
      });

      await db.orm.public.User.where({ id: student.id }).updateFirst({
        role: "auditor",
      });

      const changedRole = await run(getActor({ userId: studentId }));

      const changedRoleStatus = await handlerStatus(
        async () =>
          await filesRoute.GET(filesEvent(studentToken, validStudentSession))
      );

      expect({
        role: changedRole?.role,
        status: changedRoleStatus,
      }).toStrictEqual({ role: "auditor", status: 404 });

      const unavailable = await authorizeFileDownload({
        grant: {
          contentType: "application/pdf",
          expiresAt: Math.floor(Date.now() / 1000) + 60,
          fileName: "private.pdf",
          inline: false,
          key: "test/private.pdf",
          role: "student",
          userId: studentId,
        },
        loadActor: async () =>
          await Promise.resolve({
            error: new Error("database unavailable"),
            ok: false as const,
          }),
        session: { user: { emailVerified: true, id: studentId } },
      });

      const revokedUser = await createUser(db, institutionId, {
        role: "adviser",
        slug: "revoked-adviser",
      });

      await db.orm.public.Session.create({
        expiresAt: new Date("2030-01-01T00:00:00.000Z"),
        token: "revoked-session-token",
        userId: revokedUser.id,
      });

      await run(
        deactivateAccount({
          actor: adminActor,
          reason: "Access revoked for an integration check.",
          userId: String(revokedUser.id),
        })
      );

      const revokedSessionCount = await db.orm.public.Session.where({
        userId: revokedUser.id,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const revokedStatus = await handlerStatus(
        async () =>
          await filesRoute.GET(
            filesEvent(
              tokenFor(String(revokedUser.id), "adviser"),
              routeSession(String(revokedUser.id))
            )
          )
      );

      expect({
        revokedDownload: revokedStatus,
        sessionCount: revokedSessionCount,
        unavailable,
      }).toStrictEqual({
        revokedDownload: 404,
        sessionCount: 0,
        unavailable: "unavailable",
      });
    });
  });

  it("rejects revoked OJT record exports after a role change or session loss", async () => {
    await withHarness(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const student = await createUser(db, institutionId, {
        role: "student",
        slug: "export-student",
      });

      const studentId = String(student.id);
      const studentActor = await run(getActor({ userId: studentId }));

      if (studentActor === null) {
        throw new Error("Expected an active student actor.");
      }

      const missing = await exportStudentOjtRecords(studentActor, {
        format: "csv",
        placementSlug: "missing-placement",
      });

      expect(missing).toStrictEqual({
        message: "Placement record not found.",
        ok: false,
        status: 404,
      });

      const missingExportStatus = await handlerStatus(
        async () =>
          await exportRoute.GET(exportEvent("missing-placement", null))
      );

      expect(missingExportStatus).toBe(401);

      await db.orm.public.User.where({ id: student.id }).updateFirst({
        role: "auditor",
      });

      const changedActor = await run(getActor({ userId: studentId }));

      if (changedActor === null) {
        throw new Error("Expected the changed role actor.");
      }

      const revoked = await exportStudentOjtRecords(changedActor, {
        format: "csv",
        placementSlug: "missing-placement",
      });

      expect(revoked).toMatchObject({ ok: false, status: 403 });

      const revokedExportStatus = await handlerStatus(
        async () =>
          await exportRoute.GET(
            exportEvent("missing-placement", routeSession(studentId))
          )
      );

      expect(revokedExportStatus).toBe(403);
    });
  });

  it("revokes impersonated sessions and outgoing impersonation sessions on deactivation", async () => {
    await withHarness(async ({ db, run }) => {
      const { actor: adminActor, institutionId } = await seedAdmin(db);

      const target = await createUser(db, institutionId, {
        role: "student",
        slug: "impersonated-target",
      });

      const other = await createUser(db, institutionId, {
        role: "student",
        slug: "impersonation-other",
      });

      const expiresAt = new Date("2030-01-01T00:00:00.000Z");

      await db.orm.public.Session.createAll([
        {
          expiresAt,
          token: "target-own-session",
          userId: target.id,
        },
        {
          expiresAt,
          impersonatedById: BigInt(adminActor.userId),
          token: "target-impersonated-session",
          userId: target.id,
        },
        {
          expiresAt,
          impersonatedById: target.id,
          token: "target-outgoing-impersonation",
          userId: other.id,
        },
        {
          expiresAt,
          token: "unrelated-session",
          userId: other.id,
        },
      ]);

      await run(
        deactivateAccount({
          actor: adminActor,
          reason: "Revoke impersonation for this integration check.",
          userId: String(target.id),
        })
      );

      expect({
        remainingTargetSessions: await db.orm.public.Session.where((x) =>
          or(x.impersonatedById.eq(target.id), x.userId.eq(target.id))
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        unrelatedSessions: await db.orm.public.Session.where({
          token: "unrelated-session",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
      }).toStrictEqual({
        remainingTargetSessions: 0,
        unrelatedSessions: 1,
      });
    });
  });

  it("protects the Admin display name while saving it for the other four roles", async () => {
    await withHarness(async ({ db }) => {
      const { actor: adminActor, institutionId } = await seedAdmin(db);

      await db.orm.public.User.where({
        id: BigInt(adminActor.userId),
      }).updateFirst({ emailVerified: true });

      const adviser = await createUser(db, institutionId, {
        role: "adviser",
        slug: "profile-adviser",
      });

      const auditor = await createUser(db, institutionId, {
        role: "auditor",
        slug: "profile-auditor",
      });

      const representative = await createUser(db, institutionId, {
        role: "company_representative",
        slug: "profile-representative",
      });

      const student = await createUser(db, institutionId, {
        role: "student",
        slug: "profile-student",
      });

      const cases = [
        {
          expectedRole: "admin",
          expectedUrl: "/admin/settings/profile",
          userId: adminActor.userId,
        },
        {
          expectedRole: "adviser",
          expectedUrl: "/adviser/profile",
          userId: String(adviser.id),
        },
        {
          expectedRole: "auditor",
          expectedUrl: "/auditor/profile",
          userId: String(auditor.id),
        },
        {
          expectedRole: "company_representative",
          expectedUrl: "/company-representative/profile",
          userId: String(representative.id),
        },
        {
          expectedRole: "student",
          expectedUrl: "/student/profile",
          userId: String(student.id),
        },
      ] as const;

      const runProfileAction = async (
        entry: (typeof cases)[number],
        input: {
          request: Request;
          session: App.Locals["session"];
          url: URL;
        }
      ) => {
        switch (entry.expectedRole) {
          case "admin": {
            return await adminProfileRoute.actions.default(
              requestEvent({
                params: {},
                request: input.request,
                routeId: "/(admin)/admin/settings/profile",
                session: input.session,
                url: input.url,
              })
            );
          }

          case "adviser": {
            return await adviserProfileRoute.actions.default(
              requestEvent({
                params: {},
                request: input.request,
                routeId: "/(adviser)/adviser/profile",
                session: input.session,
                url: input.url,
              })
            );
          }

          case "auditor": {
            return await auditorProfileRoute.actions.default(
              requestEvent({
                params: {},
                request: input.request,
                routeId: "/(auditor)/auditor/profile",
                session: input.session,
                url: input.url,
              })
            );
          }

          case "company_representative": {
            return await representativeProfileRoute.actions.default(
              requestEvent({
                params: {},
                request: input.request,
                routeId:
                  "/(company-representative)/company-representative/profile",
                session: input.session,
                url: input.url,
              })
            );
          }

          case "student": {
            return await studentProfileRoute.actions.default(
              requestEvent({
                params: {},
                request: input.request,
                routeId: "/(student)/student/profile",
                session: input.session,
                url: input.url,
              })
            );
          }

          default: {
            throw new Error("Unexpected profile role");
          }
        }
      };

      const runProfileLoad = async (
        entry: (typeof cases)[number],
        input: {
          email: string;
          name: string;
          session: App.Locals["session"];
          url: URL;
        }
      ) => {
        switch (entry.expectedRole) {
          case "admin": {
            const loaded = await adminProfileRoute.load(
              serverLoadEvent({
                parent: async () =>
                  await Promise.resolve({
                    actor: adminActor,
                    failedNotices: 0,
                    flash: null,
                    term: null,
                    termsHold: null,
                    unreadNotices: 0,
                    user: { email: input.email, name: input.name },
                  }),
                routeId: "/(admin)/admin/settings/profile",
                session: input.session,
                url: input.url,
              })
            );

            return { account: loaded.account, ...(await loaded.deferred) };
          }

          case "adviser": {
            return await adviserProfileRoute.load(
              serverLoadEvent({
                parent: async () =>
                  await Promise.resolve({
                    account: {
                      email: input.email,
                      name: input.name,
                      role: "adviser" as const,
                    },
                    flash: null,
                    termsHold: null,
                  }),
                routeId: "/(adviser)/adviser/profile",
                session: input.session,
                url: input.url,
              })
            );
          }

          case "auditor": {
            return await auditorProfileRoute.load(
              serverLoadEvent({
                parent: async () =>
                  await Promise.resolve({
                    account: {
                      email: input.email,
                      name: input.name,
                      role: "auditor" as const,
                    },
                    flash: null,
                    termsHold: null,
                  }),
                routeId: "/(auditor)/auditor/profile",
                session: input.session,
                url: input.url,
              })
            );
          }

          case "company_representative": {
            const loaded = await representativeProfileRoute.load(
              serverLoadEvent({
                parent: async () =>
                  await Promise.resolve({
                    account: {
                      email: input.email,
                      name: input.name,
                      role: "company_representative" as const,
                    },
                    flash: null,
                    termsHold: null,
                  }),
                routeId:
                  "/(company-representative)/company-representative/profile",
                session: input.session,
                url: input.url,
              })
            );

            return { account: loaded.account, ...(await loaded.deferred) };
          }

          case "student": {
            throw new Error("Student profile loads are checked separately.");
          }

          default: {
            throw new Error("Unexpected profile role");
          }
        }
      };

      const [adminCase, ...otherCases] = cases;

      const adminBefore = await db.orm.public.User.where({
        id: BigInt(adminCase.userId),
      }).firstOrThrow();

      const adminForm = new FormData();

      adminForm.set("name", "Updated admin");

      const adminHeaders = new Headers({ "x-test-user-id": adminCase.userId });

      const adminUrl = new URL(`http://localhost${adminCase.expectedUrl}`);

      const adminRequest = new Request(adminUrl, {
        body: adminForm,
        headers: adminHeaders,
        method: "POST",
      });

      const adminResult = await runProfileAction(adminCase, {
        request: adminRequest,
        session: routeSession(adminCase.userId),
        url: adminUrl,
      });

      const adminUpdated = await db.orm.public.User.where({
        id: BigInt(adminCase.userId),
      }).firstOrThrow();

      expect(adminResult).toMatchObject({
        data: {
          error:
            "Admin name changes require the school-authorized recovery or correction process.",
          fieldErrors: {},
        },
        status: 403,
      });
      expect(adminUpdated.name).toBe(adminBefore.name);

      const adminLoaded = await runProfileLoad(adminCase, {
        email: adminUpdated.email,
        name: adminUpdated.name,
        session: routeSession(adminCase.userId, true, {
          email: adminUpdated.email,
          name: adminUpdated.name,
        }),
        url: adminUrl,
      });

      expect(adminLoaded).toStrictEqual({
        account: {
          email: adminUpdated.email,
          name: adminUpdated.name,
          role: "admin",
        },
        contactNumber: adminUpdated.phoneNumber ?? "",
      });

      await Promise.all(
        otherCases.map(async (entry) => {
          const before = await db.orm.public.User.where({
            id: BigInt(entry.userId),
          }).firstOrThrow();

          const nextName = `Updated ${entry.expectedRole}`;
          const form = new FormData();

          form.set("name", nextName);

          const headers = new Headers({ "x-test-user-id": entry.userId });
          const url = new URL(`http://localhost${entry.expectedUrl}`);

          const request = new Request(url, {
            body: form,
            headers,
            method: "POST",
          });

          const session = routeSession(entry.userId);

          const result = await runProfileAction(entry, {
            request,
            session,
            url,
          });

          const updated = await db.orm.public.User.where({
            id: BigInt(entry.userId),
          }).firstOrThrow();

          const currentSession = routeSession(entry.userId, true, {
            email: updated.email,
            name: updated.name,
          });

          const loaded =
            entry.expectedRole === "student"
              ? null
              : await runProfileLoad(entry, {
                  email: updated.email,
                  name: updated.name,
                  session: currentSession,
                  url,
                });

          expect(result).toStrictEqual({
            saved: {
              changes: [
                {
                  after: nextName,
                  before: before.name,
                  label: "Display name",
                },
              ],
              intent: "profile",
              name: nextName,
              text: `Display name changed from ${before.name} to ${nextName}.`,
              title: "Profile updated",
            },
          });
          expect(updated.name).toBe(nextName);

          const account = {
            email: updated.email,
            name: nextName,
            role: entry.expectedRole,
          };

          const expectedLoaded =
            entry.expectedRole === "company_representative"
              ? { account, company: null }
              : { account };

          expect(loaded).toStrictEqual(
            entry.expectedRole === "student" ? null : expectedLoaded
          );
        })
      );

      const deniedEvent = requestEvent({
        params: {},
        request: new Request("http://localhost/adviser/profile", {
          body: new FormData(),
          method: "POST",
        }),
        routeId: "/(adviser)/adviser/profile",
        session: routeSession(String(auditor.id)),
        url: new URL("http://localhost/adviser/profile"),
      });

      await expect(
        adviserProfileRoute.actions.default(deniedEvent)
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  it("uses only current role paths for stored notices and invitation emails", async () => {
    const subjectTypes = [
      "placement",
      "weekly_report",
      "external_placement",
      "external_placement_request",
      "company_complaint",
      "account_correction",
      "account_correction_request",
      "announcement",
      "application",
      "internship_application",
      "offer",
      "requirement",
      "document_submission",
      "placement_request",
      "time_record",
    ] as const;

    const noticePaths = subjectTypes.map((subjectType) => {
      const href = studentNoticeRecordPath(subjectType, "sample-slug");

      return {
        hasCurrentRolePath: href?.startsWith("/student/") ?? false,
        hasRetiredRoute: hasRetiredRoute(href ?? ""),
        subjectType,
      };
    });

    expect(noticePaths).toStrictEqual(
      subjectTypes.map((subjectType) => ({
        hasCurrentRolePath: true,
        hasRetiredRoute: false,
        subjectType,
      }))
    );

    expect(
      studentNoticeRecordPath("privacy_request", "sample-slug")
    ).toBeNull();

    expect(
      Object.values(adminNoticeTemplates).map((template) => ({
        hasRetiredRoute: hasRetiredRoute(
          renderNoticeBody(template, {
            company: "Sample Company",
            date: "2026-01-01",
            document: "MOU",
            employer: "Sample Representative",
            studentId: "2026-0001",
          })
        ),
        template,
      }))
    ).toStrictEqual(
      Object.values(adminNoticeTemplates).map((template) => ({
        hasRetiredRoute: false,
        template,
      }))
    );

    mailState.sent.length = 0;

    await withHarness(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const email = "email.link@test.local";

      await run(
        inviteStaff({
          actor,
          email,
          name: "Email Link Adviser",
          role: "adviser",
        })
      );

      await expect(deliverInvitation(email)).resolves.toBe("accepted");

      const [message] = mailState.sent;

      expect(message?.to).toBe(email);
      expect(message?.text).toContain(
        "https://catalyst.example.test/activate?token="
      );
      expect(hasRetiredRoute(message?.text ?? "")).toBeFalsy();
    });
  });

  it("retires admin placement, reports, permissions and privacy intake routes and permissions", async () => {
    const adminRoot = path.resolve(
      import.meta.dirname,
      "../../src/routes/(admin)/admin"
    );

    expect({
      dataRequests: existsSync(path.join(adminRoot, "data-requests")),
      memberships: existsSync(path.join(adminRoot, "memberships")),
      permissions: existsSync(path.join(adminRoot, "permissions")),
      placements: existsSync(path.join(adminRoot, "placements")),
      reports: existsSync(path.join(adminRoot, "reports")),
    }).toStrictEqual({
      dataRequests: false,
      memberships: false,
      permissions: false,
      placements: false,
      reports: false,
    });

    const studentRoot = path.resolve(
      import.meta.dirname,
      "../../src/routes/(student)/student"
    );

    expect({
      dataRequests: existsSync(path.join(studentRoot, "data-requests")),
    }).toStrictEqual({ dataRequests: false });

    const routeRoot = path.resolve(import.meta.dirname, "../../src/routes");
    const authRoot = path.join(routeRoot, "(auth)/sign-up");

    expect({
      companyManager: existsSync(path.join(routeRoot, "(company-manager)")),
      employer: existsSync(path.join(routeRoot, "(employer)")),
      employerSignUp: existsSync(path.join(authRoot, "employer")),
      signUpEmployer: existsSync(path.join(routeRoot, "sign-up/employer")),
    }).toStrictEqual({
      companyManager: false,
      employer: false,
      employerSignUp: false,
      signUpEmployer: false,
    });

    await withHarness(async ({ db, run }) => {
      const permissionTables = await db.query(
        db.raw
          .sql`SELECT to_regclass('public.permission_grants')::text AS table_name`
          .returnsRow({ table_name: "pg/text@1" })
          .build()
      );

      expect(permissionTables).toStrictEqual([{ table_name: null }]);

      const { actor } = await seedAdmin(db);

      const outcome = await run(
        outcomeOf(
          authorize({
            action: "read",
            actor,
            resource: "placement",
            targetType: "placement",
          })
        )
      );

      expect(outcome.code).toBe("FORBIDDEN");
    });
  });
});

describe("identity preflight inventory", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("reports the cutover inventory without blockers on a consistent copy", async () => {
    await runFixture("", (result) => {
      expect(result.status).toBe(0);
      const lines = result.stdout.trim().split("\n");

      expect(lines).toStrictEqual([
        "users.admin=0",
        "users.adviser=0",
        "users.auditor=0",
        "users.company_representative=0",
        "users.company_manager=1",
        "users.employer=1",
        "users.student=1",
        "grants.admin=0",
        "grants.adviser=0",
        "grants.auditor=0",
        "grants.company_representative=0",
        "grants.company_manager=1",
        "grants.employer=1",
        "grants.student=0",
        "invitations.legacy_users=1",
        "participant_roles.employer=1",
        "participant_roles.company_manager=1",
        "audit_actor_roles.employer=1",
        "audit_actor_roles.company_manager=1",
        "sessions.affected=2",
      ]);
    });
  });

  it("ignores unlinked representative placeholders when checking ownership", async () => {
    await runFixture(
      `INSERT INTO users VALUES (4, 'employer', NULL), (5, 'employer', NULL);
       INSERT INTO companies VALUES (8, 4, 2), (9, 5, 2);
       INSERT INTO company_representatives VALUES
         (8, NULL, 'active', true),
         (9, NULL, 'active', true);`,
      (result) => {
        expect(result.status).toBe(0);
        expect(result.stderr).toBe("");
      }
    );
  });

  it.each([
    [
      "reviewer_assignment_conflict",
      "UPDATE companies SET assigned_manager_id = 3;",
    ],
    [
      "ownership_role_conflict",
      "UPDATE company_representatives SET user_id = 3;",
    ],
    ["multiple_ownership", "INSERT INTO companies VALUES (8, 1, 2);"],
    [
      "duplicate_active_representative",
      "INSERT INTO users VALUES (4, 'employer', NULL); INSERT INTO company_representatives VALUES (7, 4, 'active', true);",
    ],
    [
      "representative_owner_mismatch",
      "DELETE FROM company_representatives; INSERT INTO users VALUES (4, 'employer', NULL); INSERT INTO company_representatives VALUES (7, 4, 'active', true);",
    ],
    ["missing_owner", "UPDATE companies SET employer_user_id = NULL;"],
    [
      "unlinked_legacy_employer",
      "INSERT INTO users VALUES (4, 'employer', NULL);",
    ],
    [
      "ambiguous_pending_claim",
      "INSERT INTO employer_claims VALUES (7, 3, 'pending');",
    ],
  ] as const)("blocks cutover on %s", async (blocker, extraSql) => {
    await runFixture(extraSql, (result) => {
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(blocker);
    });
  });
});
