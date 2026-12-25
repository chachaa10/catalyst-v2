import { ruleAppliesToNewApplication } from "@core/modules/verification/domain/evidence";
import type { Actor } from "@core/shared/actor";
import { withActiveDatabase, withTransaction } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

const day = 86_400_000;

export const transaction = <A>(work: (db: DatabaseClient) => Promise<A>) =>
  withTransaction(
    withActiveDatabase((db) => Effect.tryPromise(async () => await work(db)))
  );

export const active = { status: "active", banned: false } as const;

export const principal = async (db: DatabaseClient, actor: Actor) =>
  await db.user.findFirst({
    where: {
      ...active,
      id: BigInt(actor.userId),
      role: actor.role,
    },
    select: { id: true, institutionId: true },
  });

export type RequestRow = NonNullable<
  Awaited<ReturnType<DatabaseClient["verificationRequest"]["findUnique"]>>
>;

export const attachEvidenceForNewCompany = async (
  db: DatabaseClient,
  input: {
    companyId: bigint;
    institutionId: bigint;
    organizationType: string;
  }
) => {
  const rules = await db.evidenceRule.findMany({
    orderBy: [{ name: "asc" }, { version: "desc" }],
    where: { institutionId: input.institutionId },
  });

  const latestByName = new Map<string, (typeof rules)[number]>();

  for (const rule of rules) {
    if (!latestByName.has(rule.name)) {
      latestByName.set(rule.name, rule);
    }
  }

  const applicable = [...latestByName.values()].filter((rule) =>
    ruleAppliesToNewApplication({
      applicability: rule.applicability,
      organization: input.organizationType,
      organizationTypes: rule.organizationTypes,
    })
  );

  if (applicable.length === 0) {
    return 0;
  }

  const created = await db.evidenceObligation.createMany({
    data: applicable.map((rule) => ({
      companyId: input.companyId,
      name: rule.name,
      required: rule.required,
      ruleId: rule.id,
    })),
    skipDuplicates: true,
  });

  return created.count;
};

export interface LegacyVerificationCommand {
  readonly action:
    | "claim"
    | "note"
    | "clarify"
    | "revision"
    | "resubmit"
    | "approve"
    | "reject"
    | "withdraw"
    | "reassign";
  readonly reference: string;
  readonly target?: string | undefined;
  readonly text?: string | undefined;
}

const review = (
  row: RequestRow,
  userId: bigint,
  input: LegacyVerificationCommand,
  now: Date
) => {
  const { action, text } = input;

  if (row.status === "revision") {
    return null;
  }

  if (action === "claim") {
    return row.ownerId === null
      ? ({
          ownerId: userId,
          status: row.status === "submitted" ? "reviewing" : row.status,
        } as const)
      : null;
  }

  if (
    row.ownerId !== userId ||
    row.activityAt === null ||
    now.getTime() - row.activityAt.getTime() >= 5 * day
  ) {
    return null;
  }

  if (
    ["note", "clarify", "revision"].includes(action) &&
    (text ?? "").trim() === ""
  ) {
    return null;
  }

  const status = {
    approve: "approved",
    reject: "rejected",
    revision: "revision",
    note: row.status,
    clarify: row.status,
  } as const;

  if (action === "withdraw" || action === "resubmit" || action === "reassign") {
    return null;
  }

  return { ownerId: userId, status: status[action] };
};

export const transition = async (
  db: DatabaseClient,
  row: RequestRow,
  actor: Actor,
  input: LegacyVerificationCommand,
  now: Date
) => {
  const { target, action } = input;
  const userId = BigInt(actor.userId);

  const available = async (id: bigint) =>
    await db.user.findFirst({
      where: {
        ...active,
        id,
        institutionId: row.institutionId,
        role: "auditor",
      },
      select: { id: true },
    });

  if (action === "reassign") {
    if (
      actor.role !== "admin" ||
      target === undefined ||
      !(await available(BigInt(target)))
    ) {
      return null;
    }

    return {
      ownerId: BigInt(target),
      status: row.status === "submitted" ? "reviewing" : row.status,
    } as const;
  }

  if (action === "withdraw" && row.applicantId === userId) {
    return { ownerId: row.ownerId, status: "withdrawn" as const };
  }

  if (
    action === "resubmit" &&
    row.applicantId === userId &&
    row.status === "revision"
  ) {
    const owner = row.ownerId === null ? null : await available(row.ownerId);

    return { ownerId: owner?.id ?? null, status: "resubmitted" as const };
  }

  if (actor.role !== "auditor") {
    return null;
  }

  return review(row, userId, input, now);
};
