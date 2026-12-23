import { Data, Effect, Schema } from "effect";

import type { Database } from "./index";

const name = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(100)
);

const deployment = Schema.Struct({
  authorization: Schema.optional(
    Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  email: Schema.String.check(
    Schema.isPattern(/^[^@\s]+@[^@\s]+\.[^@\s]+$/u),
    Schema.isMaxLength(254)
  ),
  givenName: name,
  passwordHash: Schema.String.check(
    Schema.isPattern(/^[a-f0-9]{32}:[a-f0-9]{128}$/u)
  ),
  replaces: Schema.optional(Schema.String.check(Schema.isMinLength(1))),
  surname: name,
});

class DeploymentFailed extends Data.TaggedError("DeploymentFailed")<{
  message: string;
}> {}

const select = { email: true, id: true, slug: true } as const;

type DeploymentInput = Partial<
  Record<keyof typeof deployment.Type, string | undefined>
>;

const auditActions = {
  create: "admin_provisioned",
  replace: "admin_handover",
  reuse: "admin_provisioned",
} as const;

const decision = (
  input: typeof deployment.Type,
  admins: readonly { email: string; slug: string; status: string }[]
) => {
  const [current] = admins;

  if (admins.length > 1 || current?.status === "pending_activation") {
    return "reject";
  }

  if (input.replaces === undefined && input.authorization === undefined) {
    if (!current) {
      return "create";
    }

    return current.email === input.email.toLowerCase() ? "reuse" : "reject";
  }

  if (
    !current ||
    input.replaces !== current.slug ||
    input.authorization === undefined
  ) {
    return "reject";
  }

  return "replace";
};

export const deployAdmin = (db: Database, raw: DeploymentInput) =>
  Effect.gen(function* applyDeployment() {
    const input = yield* Schema.decodeUnknownEffect(deployment)(raw).pipe(
      Effect.mapError(
        () =>
          new DeploymentFailed({
            message: "Invalid Admin deployment credentials.",
          })
      )
    );

    const email = input.email.toLowerCase();

    const result = yield* Effect.tryPromise({
      catch: () =>
        new DeploymentFailed({
          message:
            "Admin deployment failed. Check the target and account ownership.",
        }),
      try: async () =>
        await db.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-identity-admin-limit'), hashtext('active-admins'))`;

          const admins = await tx.user.findMany({
            where: {
              role: "admin",
              status: { in: ["active", "pending_activation"] },
            },
            select: { ...select, status: true, institutionId: true },
            take: 2,
          });

          const [current] = admins;

          const action = decision(input, admins);

          if (action === "reject") {
            return null;
          }

          if (action === "reuse" && current) {
            return { email, id: current.id, slug: current.slug };
          }

          if (current) {
            await tx.user.update({
              where: { id: current.id },
              data: {
                status: "deactivated",
                banned: true,
                banReason: "Admin handover",
              },
            });
            await tx.session.deleteMany({
              where: {
                OR: [{ userId: current.id }, { impersonatedById: current.id }],
              },
            });
          }

          const successor = await tx.user.create({
            select,
            data: {
              email,
              emailVerified: true,
              givenName: input.givenName,
              surname: input.surname,
              name: [input.givenName, input.surname].join(" "),
              slug: crypto.randomUUID(),
              role: "admin",
              status: "active",
              institutionId: current?.institutionId ?? null,
            },
          });

          await tx.account.create({
            data: {
              userId: successor.id,
              accountId: String(successor.id),
              providerId: "credential",
              password: input.passwordHash,
            },
          });
          await tx.auditLog.create({
            data: {
              action: auditActions[action],
              entityType: "user",
              entityId: successor.id,
              reason: input.authorization ?? null,
              previousValues: { admin: current?.slug ?? null },
              newValues: { admin: successor.slug },
            },
          });

          return successor;
        }),
    });

    if (!result) {
      return yield* new DeploymentFailed({
        message:
          "Resolve conflicting administrators or supply the current Admin and school authorization.",
      });
    }

    return result;
  });
