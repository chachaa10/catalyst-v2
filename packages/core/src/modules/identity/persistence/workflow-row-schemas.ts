import { Schema } from "effect";

const workflowRoleSchema = Schema.Literals([
  "admin",
  "auditor",
  "company_representative",
  "student",
  "adviser",
]);

export const activationUserRowSchema = Schema.Struct({
  id: Schema.BigInt,
  role: workflowRoleSchema,
});

export const recoveryChallengeRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  value: Schema.String,
});

export const recoveryTargetRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
});

export const recoveryAdminRowSchema = Schema.Struct({
  institutionId: Schema.NullOr(Schema.BigInt),
});

export const recoveryUserRowSchema = Schema.Struct({
  id: Schema.BigInt,
  role: workflowRoleSchema,
});

export const accountProfileRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
  name: Schema.String,
  phoneNumber: Schema.NullOr(Schema.String),
});

export const deploymentAdminRecordRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
  institutionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: Schema.String,
});

export const deploymentAdminRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
  slug: Schema.String,
});
