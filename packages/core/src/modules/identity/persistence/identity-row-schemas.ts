import { Schema } from "effect";

const userRoleSchema = Schema.Literals([
  "admin",
  "auditor",
  "company_representative",
  "student",
  "adviser",
]);

const userStatusSchema = Schema.Literals([
  "pending_activation",
  "active",
  "deactivated",
  "archived",
]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const identityUserSchema = Schema.Struct({
  banned: Schema.Boolean,
  createdAt: Schema.Date,
  email: Schema.String,
  id: Schema.BigInt,
  institution: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  institutionId: Schema.NullOr(Schema.BigInt),
  name: Schema.String,
  role: userRoleSchema,
  slug: Schema.String,
  status: userStatusSchema,
  updatedAt: Schema.Date,
});

export const companyScopeRowSchema = Schema.Struct({
  slug: Schema.String,
});

export const programScopeRowSchema = Schema.Struct({
  program: Schema.Struct({ slug: Schema.String }),
});

export const permissionGrantRowSchema = Schema.Struct({
  action: Schema.String,
  allowed: Schema.Boolean,
  resource: Schema.String,
  role: userRoleSchema,
});

export const invitedUserRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
  name: Schema.String,
  role: userRoleSchema,
});

export const accountSecurityRowSchema = Schema.Struct({
  email: Schema.String,
  emailVerified: Schema.Boolean,
  id: Schema.BigInt,
  status: userStatusSchema,
  twoFactorEnabled: Schema.Boolean,
});

export const sessionSecurityRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  expiresAt: Schema.Date,
  id: Schema.BigInt,
  ipAddress: Schema.NullOr(Schema.String),
  token: Schema.String,
  userAgent: Schema.NullOr(Schema.String),
});

export const sessionTargetRowSchema = Schema.Struct({
  id: Schema.BigInt,
  ipAddress: Schema.NullOr(Schema.String),
  token: Schema.String,
  userAgent: Schema.NullOr(Schema.String),
});

export const policyRowSchema = Schema.Struct({
  contentUrl: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  effectiveAt: Schema.Date,
  id: Schema.BigInt,
  inlineBody: Schema.NullOr(Schema.String),
  version: Schema.String,
});

export const acceptedPolicyRowSchema = Schema.Struct({
  termsPolicy: policyRowSchema,
});
