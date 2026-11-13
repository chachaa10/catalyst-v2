import { goto } from "$app/navigation";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
} from "@catalyst-v2/auth/password-policy";
import { superForm } from "sveltekit-superforms";
import { zod4Client } from "sveltekit-superforms/adapters";
import { z } from "zod";

import { authClient } from "../auth-client";
import { settle } from "../settle";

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

export type SignInOutcome =
  | { ok: true }
  | {
      ok: false;
      code:
        | "EMAIL_NOT_VERIFIED"
        | "ACCOUNT_DEACTIVATED"
        | "RATE_LIMIT"
        | "INVALID"
        | "OFFLINE";
      message: string;
    };

export const submitSignIn = async (
  value: SignInInput
): Promise<SignInOutcome> => {
  const response = await settle(() =>
    fetch("/api/login", {
      body: JSON.stringify(value),
      headers: { "content-type": "application/json" },
      method: "POST",
    })
  );

  if (!response.ok) {
    return {
      code: "OFFLINE",
      message: "The sign-in service is unavailable. Try again.",
      ok: false,
    };
  }

  const { ok: responseOk, status } = response.value;

  if (responseOk) {
    return { ok: true };
  }

  if (status === 403) {
    const parsed = await settle(
      async () =>
        (await response.value.json()) as {
          code?: string;
          message?: string;
        } | null
    );
    const payload = parsed.ok ? parsed.value : null;
    if (payload?.code === "EMAIL_NOT_VERIFIED") {
      return {
        code: "EMAIL_NOT_VERIFIED",
        message: payload.message ?? "Verify your email before you sign in.",
        ok: false,
      };
    }
    if (payload?.code === "ACCOUNT_DEACTIVATED") {
      return {
        code: "ACCOUNT_DEACTIVATED",
        message: payload.message ?? "This account is deactivated.",
        ok: false,
      };
    }
  }

  if (status === 429) {
    return {
      code: "RATE_LIMIT",
      message: "Too many attempts. Wait a moment and try again.",
      ok: false,
    };
  }

  return {
    code: "INVALID",
    message: "The account or password is incorrect.",
    ok: false,
  };
};

export interface SignInUi {
  emailNotVerified: boolean;
  serverError: string;
}

export const applySignInOutcome = (
  outcome: Extract<SignInOutcome, { ok: false }>,
  ui: SignInUi
): void => {
  ui.serverError = outcome.message;
  ui.emailNotVerified = outcome.code === "EMAIL_NOT_VERIFIED";
};

export const handleSignInUpdate = async (
  form: { data: SignInInput; valid: boolean },
  ui: SignInUi
): Promise<void> => {
  if (!form.valid) {
    return;
  }
  ui.serverError = "";
  ui.emailNotVerified = false;
  const outcome = await submitSignIn(form.data);
  if (outcome.ok) {
    await goto("/dashboard");
    return;
  }
  applySignInOutcome(outcome, ui);
};
export const makeSignInForm = (ui: SignInUi) =>
  superForm(signInDefaults, {
    SPA: true,
    onUpdate: ({ form }) => handleSignInUpdate(form, ui),
    validators: zod4Client(signInSchema),
  });

export interface SignUpUi {
  accountCreated: boolean;
  serverError: string;
}

export interface AuthSwitchProps {
  onSuccess: () => void;
  switchToSignIn: () => void;
}

export const signUpDefaults: SignUpInput = {
  acceptTerms: false,
  address: "",
  companyName: "",
  contactName: "",
  email: "",
  industry: "",
  password: "",
};

export const submitSignUp = async (
  value: Omit<SignUpInput, "acceptTerms">
): Promise<{ ok: true } | { ok: false; message: string }> => {
  const response = await settle(() =>
    fetch("/api/signup/employer", {
      body: JSON.stringify(value),
      headers: { "content-type": "application/json" },
      method: "POST",
    })
  );

  if (!response.ok) {
    return {
      message: "The sign-up service is unavailable. Try again.",
      ok: false,
    };
  }

  if (response.value.ok) {
    return { ok: true };
  }

  if (response.value.status === 429) {
    return {
      message: "Too many attempts. Wait a moment and try again.",
      ok: false,
    };
  }

  const parsed = await settle(
    async () =>
      (await response.value.json()) as { message?: string } | null
  );
  const payload = parsed.ok ? parsed.value : null;
  return {
    message: payload?.message ?? "We could not create the account. Try again.",
    ok: false,
  };
};

export const handleSignUpUpdate = async (
  form: { data: SignUpInput; valid: boolean },
  ui: SignUpUi,
  afterSave?: () => void | Promise<void>
): Promise<void> => {
  if (!form.valid) {
    return;
  }
  ui.serverError = "";
  const { acceptTerms: _acceptTerms, ...payload } = form.data;
  const outcome = await submitSignUp(payload);
  if (outcome.ok) {
    ui.accountCreated = true;
    await afterSave?.();
    return;
  }
  ui.serverError = outcome.message;
};

export const makeSignUpForm = (
  ui: SignUpUi,
  afterSave?: () => void | Promise<void>
) =>
  superForm(signUpDefaults, {
    SPA: true,
    onUpdate: ({ form }) => handleSignUpUpdate(form, ui, afterSave),
    validators: zod4Client(signUpSchema),
  });

export const resendVerificationEmail = async (
  identifier: string
): Promise<string> => {
  const response = await settle(() =>
    fetch("/api/resend-verification", {
      body: JSON.stringify({ identifier }),
      headers: { "content-type": "application/json" },
      method: "POST",
    })
  );

  if (!response.ok) {
    return "The verification service is unavailable. Try again.";
  }

  if (response.value.status === 429) {
    return "Too many requests. Wait a moment and try again.";
  }

  return "If the account needs verification, an email is on the way.";
};

export const requestPasswordResetEmail = async (
  email: string
): Promise<boolean> => {
  const result = await settle(async () => {
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/reset-password",
    });
    return !error;
  });

  return result.ok ? result.value : false;
};

export const resetPasswordWithToken = async (
  token: string,
  newPassword: string
): Promise<boolean> => {
  const result = await settle(async () => {
    const { error } = await authClient.resetPassword({ newPassword, token });
    return !error;
  });

  return result.ok ? result.value : false;
};

export interface ForgotUi {
  sent: boolean;
  serverError: string;
}

export const forgotDefaults: ForgotInput = { email: "" };

export const handleForgotUpdate = async (
  form: { data: ForgotInput; valid: boolean },
  ui: ForgotUi
): Promise<void> => {
  if (!form.valid) {
    return;
  }
  ui.serverError = "";
  const sent = await requestPasswordResetEmail(form.data.email);
  if (sent) {
    ui.sent = true;
    return;
  }
  ui.serverError = "The password reset service is unavailable. Try again.";
};

export const makeForgotForm = (ui: ForgotUi) =>
  superForm(forgotDefaults, {
    SPA: true,
    onUpdate: ({ form }) => handleForgotUpdate(form, ui),
    validators: zod4Client(forgotPasswordSchema),
  });

export interface ResetUi {
  done: boolean;
  serverError: string;
}

export const resetDefaults: ResetInput = { confirmPassword: "", password: "" };

export const handleResetUpdate = async (
  form: { data: ResetInput; valid: boolean },
  ui: ResetUi,
  token: string | null
): Promise<void> => {
  if (!form.valid) {
    return;
  }
  ui.serverError = "";
  if (!token) {
    ui.serverError =
      "This reset link is invalid or expired. Request a new link.";
    return;
  }
  const done = await resetPasswordWithToken(token, form.data.password);
  if (done) {
    ui.done = true;
    return;
  }
  ui.serverError = "This reset link is invalid or expired. Request a new link.";
};

export const makeResetForm = (ui: ResetUi, token: string | null) =>
  superForm(resetDefaults, {
    SPA: true,
    onUpdate: ({ form }) => handleResetUpdate(form, ui, token),
    validators: zod4Client(resetPasswordSchema),
  });
