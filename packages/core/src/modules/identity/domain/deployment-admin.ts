import { Schema } from "effect";

const name = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(100)
);

export const deploymentRequestSchema = Schema.Struct({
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

export type DeploymentRequest = Schema.Schema.Type<
  typeof deploymentRequestSchema
>;

export interface DeploymentAdminRecord {
  readonly email: string;
  readonly id: bigint;
  readonly institutionId: bigint | null;
  readonly slug: string;
  readonly status: string;
}

export type DeploymentAction = "create" | "reject" | "replace" | "reuse";

export const deploymentActionOf = (
  input: DeploymentRequest,
  admins: readonly DeploymentAdminRecord[]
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

export const deploymentAuditAction = (action: DeploymentAction) =>
  action === "replace" ? "admin_handover" : "admin_provisioned";
