import { z } from "zod";

export const companyStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "suspended",
]);
export const membershipStatusSchema = z.enum(["pending", "active", "revoked"]);
export const moaStatusSchema = z.enum([
  "pending",
  "active",
  "expired",
  "rejected",
]);

export const companyDecisionSchema = z.enum([
  "approve",
  "reject",
  "suspend",
  "reinstate",
]);
export const membershipDecisionSchema = z.enum(["approve", "reject", "revoke"]);
export const moaDecisionSchema = z.enum(["approve", "reject"]);

/** The company fields that the employer writes at signup and on a resubmit. */
export const companyProfileSchema = z.object({
  address: z.string().trim().min(1).max(300),
  contactEmail: z.email(),
  contactName: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(""),
  industry: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(160),
  website: z.string().trim().max(300).default(""),
});

export const companyListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: companyStatusSchema.optional(),
});

export const membershipListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: membershipStatusSchema.optional(),
});

export const moaListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: moaStatusSchema.optional(),
});

export const decideCompanySchema = z.object({
  companyId: z.string().min(1),
  decision: companyDecisionSchema,
  reason: z.string().max(2000).default(""),
});

export const decideMembershipSchema = z.object({
  decision: membershipDecisionSchema,
  membershipId: z.string().min(1),
  reason: z.string().max(2000).default(""),
});

export const decideMoaSchema = z.object({
  decision: moaDecisionSchema,
  moaId: z.string().min(1),
  reason: z.string().max(2000).default(""),
});

export const signupEmployerSchema = z.object({
  company: companyProfileSchema,
});

export const resubmitCompanySchema = z.object({
  company: companyProfileSchema,
  companyId: z.string().min(1),
});

export type CompanyListQuery = z.infer<typeof companyListQuerySchema>;
export type MembershipListQuery = z.infer<typeof membershipListQuerySchema>;
export type MoaListQuery = z.infer<typeof moaListQuerySchema>;
export type CompanyProfile = z.infer<typeof companyProfileSchema>;
export type DecideCompanyInput = z.infer<typeof decideCompanySchema>;
export type DecideMembershipInput = z.infer<typeof decideMembershipSchema>;
export type DecideMoaInput = z.infer<typeof decideMoaSchema>;
export type SignupEmployerInput = z.infer<typeof signupEmployerSchema>;
export type ResubmitCompanyInput = z.infer<typeof resubmitCompanySchema>;

/** The employer asks to act for an existing company. */
export const requestMembershipSchema = z.object({
  companyId: z.string().trim().min(1, "Choose the company to join."),
});

export type RequestMembershipInput = z.infer<typeof requestMembershipSchema>;
