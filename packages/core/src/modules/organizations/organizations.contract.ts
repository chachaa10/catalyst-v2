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
export const membershipDecisionSchema = z.enum(["approve", "revoke"]);
export const moaDecisionSchema = z.enum(["approve", "reject"]);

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

export type CompanyListQuery = z.infer<typeof companyListQuerySchema>;
export type MembershipListQuery = z.infer<typeof membershipListQuerySchema>;
export type MoaListQuery = z.infer<typeof moaListQuerySchema>;
export type DecideCompanyInput = z.infer<typeof decideCompanySchema>;
export type DecideMembershipInput = z.infer<typeof decideMembershipSchema>;
export type DecideMoaInput = z.infer<typeof decideMoaSchema>;
