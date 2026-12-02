import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
} from "@catalyst-v2/auth/password-policy";
import { z } from "zod";

/**
 * Shared auth schemas. Both the SvelteKit actions and the TanStack Form
 * clients validate with these, so the two paths cannot drift.
 */
const passwordField = z
  .string()
  .min(PASSWORD_MIN_LENGTH, PASSWORD_POLICY_MESSAGE)
  .max(PASSWORD_MAX_LENGTH, "Use 128 characters or fewer.")
  .regex(/[0-9]/u, PASSWORD_POLICY_MESSAGE)
  .regex(/[^A-Za-z0-9\s]/u, PASSWORD_POLICY_MESSAGE);

export const signInSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or student number."),
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z.object({
  acceptTerms: z
    .boolean()
    .refine((value) => value, "Confirm that you can represent this company."),
  address: z.string().trim().min(5, "Enter the company address."),
  companyName: z.string().trim().min(2, "Enter the company name."),
  contactName: z.string().trim().min(2, "Enter the contact person."),
  email: z.email("Enter a valid work email."),
  industry: z.string().trim().min(2, "Enter the industry."),
  password: passwordField,
});

export const forgotPasswordSchema = z.object({
  email: z.email("Enter a valid email."),
});

export const resetPasswordSchema = z
  .object({
    confirmPassword: z.string().min(1, "Enter the password again."),
    password: passwordField,
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ForgotInput = z.infer<typeof forgotPasswordSchema>;
export type ResetInput = z.infer<typeof resetPasswordSchema>;

export const signInDefaults: SignInInput = { identifier: "", password: "" };

export const signUpDefaults: SignUpInput = {
  acceptTerms: false,
  address: "",
  companyName: "",
  contactName: "",
  email: "",
  industry: "",
  password: "",
};

export const forgotDefaults: ForgotInput = { email: "" };

export const resetDefaults: ResetInput = {
  confirmPassword: "",
  password: "",
};
