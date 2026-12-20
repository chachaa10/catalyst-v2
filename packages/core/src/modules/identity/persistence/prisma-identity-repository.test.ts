import type { Database } from "@catalyst-v2/db";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { identityDatabaseError } from "@core/modules/identity/application/identity-errors";
import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import {
  defaultGrantsFor,
  grantKey,
  permissionActions,
  permissionResources,
} from "@core/modules/identity/domain/permissions";
import type {
  PermissionAction,
  PermissionGrantRow,
  PermissionResource,
} from "@core/modules/identity/domain/permissions";
import { createPrismaIdentityRepository } from "@core/modules/identity/persistence/prisma-identity-repository";
import { roles } from "@core/shared/roles";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

interface StoredGrant {
  action: string;
  allowed: boolean;
  resource: string;
  role: string;
}

interface UpsertArgs {
  create: StoredGrant;
  update: { allowed: boolean };
  where: {
    role_resource_action: { action: string; resource: string; role: string };
  };
}

interface FakePermissionGrant {
  findMany: (args?: { where?: { role?: string } }) => Promise<StoredGrant[]>;
  upsert: (args: UpsertArgs) => Promise<StoredGrant | undefined>;
}

interface AuditCreateData {
  action: string;
  actorId: bigint | null;
  actorRole: string;
  entityId: bigint | null;
  entitySlug: string | null;
  entityType: string;
  newValues: { count?: number; outcome?: string };
  reason: string | null;
  requestId: string | null;
}

interface FakeAuditLog {
  create: (args: { data: AuditCreateData }) => Promise<AuditCreateData>;
}

interface FakeClient {
  $transaction: <T>(run: (tx: FakeClient) => Promise<T>) => Promise<T>;
  auditLog: FakeAuditLog;
  permissionGrant: FakePermissionGrant;
}

const grantId = (role: string, resource: string, action: string) =>
  `${role}:${resource}:${action}`;

const isDatabase = (value: unknown): value is Database =>
  typeof value === "object" &&
  value !== null &&
  "permissionGrant" in value &&
  "$transaction" in value &&
  "auditLog" in value;

const toDatabase = Schema.decodeUnknownSync(
  Schema.declare<Database>(isDatabase)
);

const auditDataFor = (input: AuditInput) =>
  ({
    action: input.action,
    actorId: input.actorId === null ? null : BigInt(input.actorId),
    actorRole: input.actorRole ?? "",
    entityId: null,
    entitySlug: input.targetId ?? null,
    entityType: input.targetType,
    newValues: { ...input.metadata, outcome: input.outcome },
    reason: input.reason ?? null,
    requestId: input.requestId ?? null,
  }) satisfies AuditCreateData;

const makeRepository = () => {
  const controls = { failAudit: false };
  const stored = new Map<string, StoredGrant>();
  const auditRows: AuditCreateData[] = [];

  const permissionGrant: FakePermissionGrant = {
    findMany: async (args) => {
      const rows = [...stored.values()];

      const filtered =
        args?.where?.role === undefined
          ? rows
          : rows.filter((row) => row.role === args.where?.role);

      return await Promise.resolve(filtered);
    },
    upsert: async (args) => {
      const unique = args.where.role_resource_action;
      const key = grantId(unique.role, unique.resource, unique.action);
      const existing = stored.get(key);

      if (existing === undefined) {
        const inserted = { ...args.create };

        stored.set(key, inserted);

        return await Promise.resolve(inserted);
      }

      const updated = { ...existing, ...args.update };

      stored.set(key, updated);

      return await Promise.resolve(updated);
    },
  };

  const auditLog: FakeAuditLog = {
    create: async (args) => {
      if (controls.failAudit) {
        throw new Error("audit write failed");
      }

      auditRows.push(args.data);

      return await Promise.resolve(args.data);
    },
  };

  const client: FakeClient = {
    async $transaction(run) {
      const storedSnapshot = new Map(
        [...stored].map(([key, row]) => [key, { ...row }])
      );

      const auditSnapshot = auditRows.map((row) => ({
        ...row,
        newValues: { ...row.newValues },
      }));

      const exit = await Effect.runPromiseExit(
        Effect.tryPromise({
          catch: () => "transaction failed",
          try: async () => await run(client),
        })
      );

      if (exit._tag === "Failure") {
        stored.clear();

        for (const [key, row] of storedSnapshot) {
          stored.set(key, row);
        }

        auditRows.length = 0;
        auditRows.push(...auditSnapshot);

        throw new Error("transaction failed");
      }

      return exit.value;
    },
    auditLog,
    permissionGrant,
  };

  const repository = createPrismaIdentityRepository(toDatabase(client));

  const replay = <A extends { auditEvents: readonly AuditInput[] }>(
    effect: Effect.Effect<A, IdentityError>
  ) =>
    Effect.tap(effect, (outcome) =>
      Effect.forEach(
        outcome.auditEvents,
        (event) =>
          controls.failAudit
            ? Effect.fail(
                identityDatabaseError("could_not_save_the_permissions")
              )
            : Effect.sync(() => {
                auditRows.push(auditDataFor(event));
              }),
        { discard: true }
      )
    );

  const withAuditReplay = {
    ...repository,
    saveGrants: (input: Parameters<typeof repository.saveGrants>[0]) =>
      Effect.map(
        replay(repository.saveGrants(input)),
        (outcome) => outcome.rows
      ),
    publishGrants: (input: Parameters<typeof repository.publishGrants>[0]) =>
      Effect.map(replay(repository.publishGrants(input)), (outcome) => ({
        rows: outcome.rows,
        status: outcome.status,
      })),
  };

  return { auditRows, client, controls, repository: withAuditReplay, stored };
};

const rowFor = (
  rows: readonly PermissionGrantRow[],
  role: PermissionGrantRow["role"],
  resource: PermissionResource,
  action: PermissionAction
) =>
  rows.find(
    (row) =>
      row.role === role && row.resource === resource && row.action === action
  );

const actor = { actorId: "1", actorRole: "admin" };

const studentTermReadOff: PermissionGrantRow = {
  action: "read",
  allowed: false,
  resource: "term",
  role: "student",
};

const studentAccountDeactivateOn: PermissionGrantRow = {
  action: "deactivate",
  allowed: true,
  resource: "account",
  role: "student",
};

const companyManagerAccountDeactivateOn: PermissionGrantRow = {
  action: "deactivate",
  allowed: true,
  resource: "account",
  role: "company_manager",
};

const companyManagerDocumentDecideOff: PermissionGrantRow = {
  action: "decide",
  allowed: false,
  resource: "company_document",
  role: "company_manager",
};

describe("Prisma identity repository permission grants", () => {
  it("saveGrants returns the merged matrix and writes one audit row", async () => {
    const { auditRows, repository } = makeRepository();

    const saved = await Effect.runPromise(
      repository.saveGrants({
        ...actor,
        rows: [studentTermReadOff, studentAccountDeactivateOn],
      })
    );

    expect(rowFor(saved, "student", "term", "read")?.allowed).toBeFalsy();
    expect(
      rowFor(saved, "student", "account", "deactivate")?.allowed
    ).toBeTruthy();
    expect(auditRows).toStrictEqual([
      {
        action: "identity.permission.save",
        actorId: 1n,
        actorRole: "admin",
        entityId: null,
        entitySlug: null,
        entityType: "permission",
        newValues: { count: 2, outcome: "done" },
        reason: null,
        requestId: null,
      },
    ]);
  });

  it("saved grants are reflected by listGrants and grantsForRole", async () => {
    const { repository } = makeRepository();

    await Effect.runPromise(
      repository.saveGrants({
        ...actor,
        rows: [studentTermReadOff, studentAccountDeactivateOn],
      })
    );

    const listed = await Effect.runPromise(repository.listGrants);

    const studentGrants = await Effect.runPromise(
      repository.grantsForRole("student")
    );

    expect(rowFor(listed, "student", "term", "read")?.allowed).toBeFalsy();
    expect(
      rowFor(listed, "student", "account", "deactivate")?.allowed
    ).toBeTruthy();
    expect(
      studentGrants.some(
        (row) => row.resource === "term" && row.action === "read"
      )
    ).toBeFalsy();
    expect(
      studentGrants.some(
        (row) => row.resource === "account" && row.action === "deactivate"
      )
    ).toBeTruthy();
  });

  it("returns the defaults when nothing is stored", async () => {
    const { repository } = makeRepository();

    const expectedDefaults = roles.flatMap((role) => {
      const defaults = new Set(defaultGrantsFor(role));

      return permissionResources.flatMap((resource) =>
        permissionActions.map((action) => ({
          action,
          allowed: defaults.has(grantKey(resource, action)),
          resource,
          role,
        }))
      );
    });

    const listed = await Effect.runPromise(repository.listGrants);

    const studentGrants = await Effect.runPromise(
      repository.grantsForRole("student")
    );

    expect(listed).toStrictEqual(expectedDefaults);
    expect(studentGrants).toStrictEqual(
      expectedDefaults.filter((row) => row.role === "student" && row.allowed)
    );
  });

  it("leaves untouched combinations at their defaults after saving one row", async () => {
    const { repository } = makeRepository();

    await Effect.runPromise(
      repository.saveGrants({ ...actor, rows: [studentTermReadOff] })
    );

    const afterSave = await Effect.runPromise(repository.listGrants);

    expect(rowFor(afterSave, "student", "term", "read")?.allowed).toBeFalsy();
    expect(rowFor(afterSave, "adviser", "term", "read")?.allowed).toBeTruthy();
    expect(rowFor(afterSave, "student", "term", "update")?.allowed).toBeFalsy();
    expect(
      rowFor(afterSave, "student", "account", "update")?.allowed
    ).toBeTruthy();
  });

  it("publishGrants persists a changed row and reports changed", async () => {
    const { auditRows, repository } = makeRepository();

    const result = await Effect.runPromise(
      repository.publishGrants({ ...actor, rows: [studentTermReadOff] })
    );

    expect(result.status).toBe("changed");
    expect(rowFor(result.rows, "student", "term", "read")?.allowed).toBeFalsy();

    const listed = await Effect.runPromise(repository.listGrants);

    expect(rowFor(listed, "student", "term", "read")?.allowed).toBeFalsy();
    expect(auditRows).toStrictEqual([
      {
        action: "identity.permission.publish",
        actorId: 1n,
        actorRole: "admin",
        entityId: null,
        entitySlug: null,
        entityType: "permission",
        newValues: { count: 1, outcome: "done" },
        reason: null,
        requestId: null,
      },
    ]);
  });

  it("publishGrants reports unchanged when rows match the effective values", async () => {
    const { auditRows, repository } = makeRepository();

    const first = await Effect.runPromise(
      repository.publishGrants({ ...actor, rows: [studentTermReadOff] })
    );

    const second = await Effect.runPromise(
      repository.publishGrants({ ...actor, rows: [studentTermReadOff] })
    );

    expect(first.status).toBe("changed");
    expect(second.status).toBe("unchanged");
    expect(rowFor(second.rows, "student", "term", "read")?.allowed).toBeFalsy();
    expect(auditRows).toHaveLength(1);
  });

  it("publishGrants reports unchanged for rows equal to the defaults", async () => {
    const { auditRows, repository, stored } = makeRepository();

    const result = await Effect.runPromise(
      repository.publishGrants({
        ...actor,
        rows: [{ ...studentTermReadOff, allowed: true }],
      })
    );

    expect(result.status).toBe("unchanged");
    expect(stored.size).toBe(0);
    expect(auditRows).toHaveLength(0);
  });

  it("publishGrants reports lockout and persists nothing for a critical admin grant", async () => {
    const { auditRows, repository, stored } = makeRepository();

    const result = await Effect.runPromise(
      repository.publishGrants({
        ...actor,
        rows: [
          {
            action: "update",
            allowed: false,
            resource: "permission",
            role: "admin",
          },
        ],
      })
    );

    expect(result.status).toBe("lockout");
    expect(
      rowFor(result.rows, "admin", "permission", "update")?.allowed
    ).toBeTruthy();
    expect(stored.size).toBe(0);
    expect(auditRows).toHaveLength(0);

    const listed = await Effect.runPromise(repository.listGrants);

    expect(
      rowFor(listed, "admin", "permission", "update")?.allowed
    ).toBeTruthy();
  });

  it("publishGrants does not lock out when a non-admin group changes", async () => {
    const { repository } = makeRepository();

    const result = await Effect.runPromise(
      repository.publishGrants({
        ...actor,
        rows: [
          studentTermReadOff,
          {
            action: "read",
            allowed: false,
            resource: "account",
            role: "adviser",
          },
        ],
      })
    );

    expect(result.status).toBe("changed");
    expect(rowFor(result.rows, "student", "term", "read")?.allowed).toBeFalsy();
    expect(
      rowFor(result.rows, "adviser", "account", "read")?.allowed
    ).toBeFalsy();
    expect(
      rowFor(result.rows, "admin", "permission", "update")?.allowed
    ).toBeTruthy();
  });

  it("stores company_manager grants under the underscored role", async () => {
    const { repository, stored } = makeRepository();

    await Effect.runPromise(
      repository.saveGrants({
        ...actor,
        rows: [
          companyManagerAccountDeactivateOn,
          companyManagerDocumentDecideOff,
        ],
      })
    );

    expect(
      stored.get(grantId("company_manager", "account", "deactivate"))?.allowed
    ).toBeTruthy();

    expect(
      stored.get(grantId("company_manager", "company_document", "decide"))
        ?.allowed
    ).toBeFalsy();
  });

  it("reads company_manager grants back through listGrants and grantsForRole", async () => {
    const { repository } = makeRepository();

    await Effect.runPromise(
      repository.saveGrants({
        ...actor,
        rows: [
          companyManagerAccountDeactivateOn,
          companyManagerDocumentDecideOff,
        ],
      })
    );

    const listed = await Effect.runPromise(repository.listGrants);

    const managerGrants = await Effect.runPromise(
      repository.grantsForRole("company_manager")
    );

    expect(
      rowFor(listed, "company_manager", "account", "deactivate")?.allowed
    ).toBeTruthy();
    expect(
      rowFor(listed, "company_manager", "company_document", "decide")?.allowed
    ).toBeFalsy();
    expect(
      managerGrants.some(
        (row) => row.resource === "account" && row.action === "deactivate"
      )
    ).toBeTruthy();
    expect(
      managerGrants.some(
        (row) => row.resource === "company_document" && row.action === "decide"
      )
    ).toBeFalsy();
  });

  it("fake upsert inserts create verbatim for a new key and applies update only for an existing key", async () => {
    const { client, stored } = makeRepository();

    await client.permissionGrant.upsert({
      create: {
        action: "read",
        allowed: true,
        resource: "term",
        role: "student",
      },
      update: { allowed: false },
      where: {
        role_resource_action: {
          action: "read",
          resource: "term",
          role: "student",
        },
      },
    });

    expect(stored.get(grantId("student", "term", "read"))).toStrictEqual({
      action: "read",
      allowed: true,
      resource: "term",
      role: "student",
    });

    await client.permissionGrant.upsert({
      create: {
        action: "read",
        allowed: true,
        resource: "term",
        role: "student",
      },
      update: { allowed: false },
      where: {
        role_resource_action: {
          action: "read",
          resource: "term",
          role: "student",
        },
      },
    });

    expect(stored.get(grantId("student", "term", "read"))).toStrictEqual({
      action: "read",
      allowed: false,
      resource: "term",
      role: "student",
    });
  });

  it("surfaces an audit write failure as a typed database error", async () => {
    const { auditRows, controls, repository } = makeRepository();

    await Effect.runPromise(
      repository.saveGrants({ ...actor, rows: [studentTermReadOff] })
    );

    controls.failAudit = true;

    const result = await Effect.runPromise(
      Effect.result(
        repository.saveGrants({
          ...actor,
          rows: [studentAccountDeactivateOn],
        })
      )
    );

    expect(result).toMatchObject({
      _tag: "Failure",
      failure: {
        _tag: "IdentityDatabaseError",
        reason: "could_not_save_the_permissions",
      },
    });

    expect(auditRows).toHaveLength(1);
  });

  it("listGrants and grantsForRole skip stored rows with an invalid resource or action", async () => {
    const { repository, stored } = makeRepository();

    stored.set(grantId("student", "bogus_resource", "read"), {
      action: "read",
      allowed: true,
      resource: "bogus_resource",
      role: "student",
    });
    stored.set(grantId("student", "term", "bogus_action"), {
      action: "bogus_action",
      allowed: true,
      resource: "term",
      role: "student",
    });

    const listed = await Effect.runPromise(repository.listGrants);

    const studentGrants = await Effect.runPromise(
      repository.grantsForRole("student")
    );

    expect(listed).toHaveLength(
      roles.length * permissionResources.length * permissionActions.length
    );
    const validResources: ReadonlySet<string> = new Set(permissionResources);
    const validActions: ReadonlySet<string> = new Set(permissionActions);

    expect(listed.some((row) => !validResources.has(row.resource))).toBeFalsy();
    expect(
      studentGrants.some((row) => !validActions.has(row.action))
    ).toBeFalsy();
    expect(rowFor(listed, "student", "term", "read")?.allowed).toBeTruthy();
  });

  it("publishGrants reports lockout from pre-existing effective state and writes nothing", async () => {
    const { auditRows, repository, stored } = makeRepository();

    stored.set(grantId("admin", "permission", "update"), {
      action: "update",
      allowed: false,
      resource: "permission",
      role: "admin",
    });

    const result = await Effect.runPromise(
      repository.publishGrants({ ...actor, rows: [studentTermReadOff] })
    );

    expect(result.status).toBe("lockout");
    expect(stored.size).toBe(1);
    expect(
      stored.get(grantId("admin", "permission", "update"))?.allowed
    ).toBeFalsy();
    expect(stored.get(grantId("student", "term", "read"))).toBeUndefined();
    expect(auditRows).toHaveLength(0);
  });

  it("publishGrants cures a pre-existing admin lockout when the candidate rows restore the critical admin grant", async () => {
    const { auditRows, repository, stored } = makeRepository();

    stored.set(grantId("admin", "permission", "update"), {
      action: "update",
      allowed: false,
      resource: "permission",
      role: "admin",
    });

    const result = await Effect.runPromise(
      repository.publishGrants({
        ...actor,
        rows: [
          {
            action: "update",
            allowed: true,
            resource: "permission",
            role: "admin",
          },
          studentTermReadOff,
        ],
      })
    );

    expect(result.status).toBe("changed");
    expect([
      rowFor(result.rows, "admin", "permission", "update")?.allowed,
      rowFor(result.rows, "student", "term", "read")?.allowed,
      stored.get(grantId("admin", "permission", "update"))?.allowed,
      stored.get(grantId("student", "term", "read"))?.allowed,
    ]).toStrictEqual([true, false, true, false]);
    expect(auditRows).toStrictEqual([
      {
        action: "identity.permission.publish",
        actorId: 1n,
        actorRole: "admin",
        entityId: null,
        entitySlug: null,
        entityType: "permission",
        newValues: { count: 2, outcome: "done" },
        reason: null,
        requestId: null,
      },
    ]);

    const listed = await Effect.runPromise(repository.listGrants);

    expect([
      rowFor(listed, "admin", "permission", "update")?.allowed,
      rowFor(listed, "student", "term", "read")?.allowed,
    ]).toStrictEqual([true, false]);
  });

  it("publishGrants publishes a one-resource UI group and leaves other resources untouched", async () => {
    const { auditRows, repository } = makeRepository();

    const groupRows: PermissionGrantRow[] = roles.flatMap((role) => {
      const defaults = new Set(defaultGrantsFor(role));

      return permissionActions.map((action) => ({
        action,
        allowed:
          defaults.has(grantKey("term", action)) &&
          !(role === "student" && action === "read"),
        resource: "term",
        role,
      }));
    });

    const result = await Effect.runPromise(
      repository.publishGrants({ ...actor, rows: groupRows })
    );

    expect(result.status).toBe("changed");
    expect(auditRows[0]?.newValues).toStrictEqual({
      count: groupRows.length,
      outcome: "done",
    });

    const listed = await Effect.runPromise(repository.listGrants);

    expect([
      rowFor(listed, "student", "term", "read")?.allowed,
      rowFor(listed, "admin", "term", "read")?.allowed,
      rowFor(listed, "adviser", "term", "read")?.allowed,
      rowFor(listed, "student", "account", "read")?.allowed,
      rowFor(listed, "student", "account", "update")?.allowed,
      rowFor(listed, "student", "term", "update")?.allowed,
    ]).toStrictEqual([false, true, true, true, true, false]);
  });

  it("publishGrants with empty rows reports unchanged and writes nothing", async () => {
    const { auditRows, repository, stored } = makeRepository();

    const result = await Effect.runPromise(
      repository.publishGrants({ ...actor, rows: [] })
    );

    expect(result.status).toBe("unchanged");
    expect(stored.size).toBe(0);
    expect(auditRows).toHaveLength(0);
  });

  it("saveGrants with empty rows resolves, reads back defaults, and still writes one audit row with count zero", async () => {
    const { auditRows, repository, stored } = makeRepository();

    const saved = await Effect.runPromise(
      repository.saveGrants({ ...actor, rows: [] })
    );

    const listed = await Effect.runPromise(repository.listGrants);

    expect(saved).toStrictEqual(listed);
    expect([
      rowFor(listed, "student", "term", "read")?.allowed,
      rowFor(listed, "admin", "permission", "update")?.allowed,
    ]).toStrictEqual([true, true]);
    expect(stored.size).toBe(0);
    expect(auditRows).toStrictEqual([
      {
        action: "identity.permission.save",
        actorId: 1n,
        actorRole: "admin",
        entityId: null,
        entitySlug: null,
        entityType: "permission",
        newValues: { count: 0, outcome: "done" },
        reason: null,
        requestId: null,
      },
    ]);
  });

  it("saveGrants dedupes duplicate keys last-wins", async () => {
    const { auditRows, repository, stored } = makeRepository();

    await Effect.runPromise(
      repository.saveGrants({
        ...actor,
        rows: [
          { ...studentTermReadOff, allowed: true },
          { ...studentTermReadOff, allowed: false },
        ],
      })
    );

    const listed = await Effect.runPromise(repository.listGrants);

    expect(rowFor(listed, "student", "term", "read")?.allowed).toBeFalsy();
    expect(stored.get(grantId("student", "term", "read"))?.allowed).toBeFalsy();
    expect(auditRows[0]?.newValues).toStrictEqual({
      count: 1,
      outcome: "done",
    });
  });

  it("publishGrants dedupes duplicate keys last-wins and reports changed", async () => {
    const { auditRows, repository, stored } = makeRepository();

    const result = await Effect.runPromise(
      repository.publishGrants({
        ...actor,
        rows: [
          { ...studentTermReadOff, allowed: true },
          { ...studentTermReadOff, allowed: false },
        ],
      })
    );

    expect(result.status).toBe("changed");
    expect(rowFor(result.rows, "student", "term", "read")?.allowed).toBeFalsy();
    expect(stored.get(grantId("student", "term", "read"))?.allowed).toBeFalsy();
    expect(auditRows[0]?.newValues).toStrictEqual({
      count: 1,
      outcome: "done",
    });
  });

  it("publishGrants reports unchanged when duplicate keys final value equals the effective value", async () => {
    const { auditRows, repository, stored } = makeRepository();

    const result = await Effect.runPromise(
      repository.publishGrants({
        ...actor,
        rows: [
          { ...studentTermReadOff, allowed: false },
          { ...studentTermReadOff, allowed: true },
        ],
      })
    );

    expect(result.status).toBe("unchanged");
    expect(
      rowFor(result.rows, "student", "term", "read")?.allowed
    ).toBeTruthy();
    expect(stored.size).toBe(0);
    expect(auditRows).toHaveLength(0);
  });
});
