import { Effect, Schema } from "effect";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export const companyStatusSchema = Schema.Literals([
  "pending",
  "approved",
  "rejected",
  "suspended",
]);

export const companyLifecycleStateSchema = Schema.Literals([
  "pending_verification",
  "needs_revision",
  "verified",
  "rejected",
  "archived",
]);

const lifecycleReasonSchema = Schema.String.pipe(
  Schema.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(2000)
  )
);

export const companyDirectoryQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(companyLifecycleStateSchema),
});

export const companyPublicProfileSchema = Schema.Struct({
  contactEmail: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isPattern(emailPattern))
    )
  ),
  contactPhone: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMaxLength(30)))
  ),
  description: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ),
  logo: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(4_000_000)))
  ),
  logoFileName: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(255))
    )
  ),
  logoMimeType: Schema.optional(Schema.Literals(["image/jpeg", "image/png"])),
  removeLogo: Schema.optional(Schema.Boolean),
  website: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(300))
    )
  ),
});

export const updateCompanyProfileSchema = Schema.Struct({
  companyId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  profile: companyPublicProfileSchema,
});

export const archiveCompanySchema = Schema.Struct({
  companyId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  reason: lifecycleReasonSchema,
});

export const restoreCompanySchema = Schema.Struct({
  companyId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  reason: lifecycleReasonSchema,
});

export const membershipStatusSchema = Schema.Literals([
  "pending",
  "active",
  "revoked",
]);

export const membershipDecisionSchema = Schema.Literals([
  "approve",
  "reject",
  "revoke",
]);

export const companyProfileSchema = Schema.Struct({
  address: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(300)
    )
  ),
  contactEmail: Schema.String.pipe(
    Schema.check(Schema.isPattern(emailPattern))
  ),
  contactName: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(160)
    )
  ),
  description: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  industry: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(120)
    )
  ),
  name: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(160)
    )
  ),
  website: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(300)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
});

export const companyListQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(companyStatusSchema),
});

export const membershipListQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(membershipStatusSchema),
});

export const decideMembershipSchema = Schema.Struct({
  decision: membershipDecisionSchema,
  membershipId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  reason: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(2000)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
});

export const signupEmployerSchema = Schema.Struct({
  company: companyProfileSchema,
});

export const resubmitCompanySchema = Schema.Struct({
  company: companyProfileSchema,
  companyId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export type CompanyListQuery = Schema.Schema.Type<
  typeof companyListQuerySchema
>;

export type CompanyDirectoryQuery = Schema.Schema.Type<
  typeof companyDirectoryQuerySchema
>;

export type UpdateCompanyProfileInput = Schema.Schema.Type<
  typeof updateCompanyProfileSchema
>;

export type ArchiveCompanyInput = Schema.Schema.Type<
  typeof archiveCompanySchema
>;

export type RestoreCompanyInput = Schema.Schema.Type<
  typeof restoreCompanySchema
>;

export type MembershipListQuery = Schema.Schema.Type<
  typeof membershipListQuerySchema
>;

export type CompanyProfile = Schema.Schema.Type<typeof companyProfileSchema>;

export type DecideMembershipInput = Schema.Schema.Type<
  typeof decideMembershipSchema
>;

export type SignupEmployerInput = Schema.Schema.Type<
  typeof signupEmployerSchema
>;

export type ResubmitCompanyInput = Schema.Schema.Type<
  typeof resubmitCompanySchema
>;

export const requestMembershipSchema = Schema.Struct({
  companyId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  proofFileId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type RequestMembershipInput = Schema.Schema.Type<
  typeof requestMembershipSchema
>;
