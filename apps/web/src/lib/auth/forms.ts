import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@catalyst-v2/auth/password-policy";
import { Schema } from "effect";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const emailSchema = Schema.String.pipe(
  Schema.check(Schema.isTrimmed(), Schema.isPattern(emailPattern))
);

const passwordField = Schema.String.pipe(
  Schema.check(
    Schema.isMinLength(PASSWORD_MIN_LENGTH),
    Schema.isMaxLength(PASSWORD_MAX_LENGTH),
    Schema.isPattern(/[0-9]/u),
    Schema.isPattern(/[^A-Za-z0-9\s]/u)
  )
);

export const signInSchema = Schema.Struct({
  identifier: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  password: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export const signUpSchema = Schema.Struct({
  acceptTerms: Schema.Boolean,
  address: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(5))
  ),
  companyName: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(2))
  ),
  contactName: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(2))
  ),
  email: emailSchema,
  industry: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(2))
  ),
  password: passwordField,
});

export const forgotPasswordSchema = Schema.Struct({
  email: emailSchema,
});

export const resetPasswordSchema = Schema.Struct({
  confirmPassword: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  password: passwordField,
});

export type SignInInput = Schema.Schema.Type<typeof signInSchema>;

export type SignUpInput = Schema.Schema.Type<typeof signUpSchema>;

export type ForgotInput = Schema.Schema.Type<typeof forgotPasswordSchema>;

export type ResetInput = Schema.Schema.Type<typeof resetPasswordSchema>;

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
