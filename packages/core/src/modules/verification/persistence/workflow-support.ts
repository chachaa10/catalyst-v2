import type { ResultType } from "@catalyst-v2/db";
import type { AuditOutcome } from "@core/modules/verification/application/audit-outcome";
import type {
  VerificationCommandInput,
  WorkflowResult,
} from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  isVerificationError,
  verificationDatabaseError,
} from "@core/modules/verification/application/verification-errors";
import type { Actor } from "@core/shared/actor";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

export type WorkflowOutcome<T> = AuditOutcome<T> & WorkflowResult<T>;

export const transaction = <A>(work: (db: DatabaseClient) => Promise<A>) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: (cause) =>
        isVerificationError(cause)
          ? cause
          : verificationDatabaseError("could_not_complete_the_action", cause),
      try: async () => await work(db),
    })
  );

export const active = { banned: false, status: "active" } as const;

const verificationRequests = (db: DatabaseClient) =>
  db.orm.public.VerificationRequest;

type RequestRow = ResultType<ReturnType<typeof verificationRequests>>;

export const principal = async (db: DatabaseClient, actor: Actor) =>
  await db.orm.public.User.select("email", "id", "institutionId", "role")
    .where({
      ...active,
      id: BigInt(actor.userId),
      role: actor.role,
    })
    .first();

const day = 86_400_000;

const review = (
  row: RequestRow,
  userId: bigint,
  input: VerificationCommandInput,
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

  if (action === "withdraw" || action === "resubmit" || action === "reassign") {
    return null;
  }

  const status = {
    approve: "approved",
    clarify: row.status,
    note: row.status,
    reject: "rejected",
    revision: "revision",
  } as const;

  return { ownerId: userId, status: status[action] };
};

export const transition = async (
  db: DatabaseClient,
  row: RequestRow,
  actor: Actor,
  input: VerificationCommandInput,
  now: Date
) => {
  const { target, action } = input;
  const userId = BigInt(actor.userId);

  const available = async (id: bigint) =>
    await db.orm.public.User.select("id")
      .where({
        ...active,
        id,
        institutionId: row.institutionId,
        role: "auditor",
      })
      .first();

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
