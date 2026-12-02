import { z } from "zod";

/** The shape and message rules of the company forms. */
export const saveCompanySchema = z.object({
  address: z.string().trim().min(4, "Enter the company address."),
  contactEmail: z.union([
    z.email("Enter a valid official email."),
    z.literal(""),
  ]),
  name: z.string().trim().min(2, "Enter the company name."),
});

export const joinCompanySchema = z.object({
  actorName: z.string().trim().min(2, "Enter your account name."),
  companyName: z.string().trim().min(2, "Enter the company name."),
});
