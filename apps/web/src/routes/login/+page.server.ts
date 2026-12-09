import { fail, redirect } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Data, Effect } from "effect";
import { z } from "zod";

import { signInSchema, signUpSchema } from "#lib/auth/forms.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { auth } from "@/services";

import type { Actions } from "./$types";
import { applyAuthCookies, field } from "./auth-action.server.js";
import type { AuthFormState } from "./form-transport.js";

const UNVERIFIED = "Verify your email before you sign in.";
const DEACTIVATED = "This account is deactivated. Contact the OJT office.";
const INVALID = "The account or password is incorrect.";
const THROTTLED = "Too many attempts. Wait a moment and try again.";
const SIGN_IN_DOWN = "The sign-in service is unavailable. Try again.";
const SIGN_UP_DOWN = "The sign-up service is unavailable. Try again.";
const SIGN_UP_FAILED = "We could not create the account. Try again.";

class AuthServiceFailure extends Data.TaggedError("AuthServiceFailure")<{
  readonly cause: unknown;
}> {}

const apiPayloadSchema = z.object({
  code: z.string().optional(),
  message: z.string().optional(),
});

type AuthRequestBody = Record<string, string | boolean>;

const payloadOf = async (response: Response) => {
  const parsed = await runServerEffect(
    Effect.tryPromise({
      catch: (cause) => new AuthServiceFailure({ cause }),
      try: async () => {
        const data: unknown = await response.json();

        return data;
      },
    })
  );

  if (!parsed.ok) {
    return null;
  }

  const payload = apiPayloadSchema.safeParse(parsed.value);

  return payload.success ? payload.data : null;
};

const send = async (event: RequestEvent, path: string, body: AuthRequestBody) =>
  await runServerEffect(
    Effect.tryPromise({
      catch: (cause) => new AuthServiceFailure({ cause }),
      try: async () =>
        await event.fetch(path, {
          body: JSON.stringify(body),
          headers: {
            accept: "application/json",
            "content-type": "application/json",
          },
          method: "POST",
        }),
    })
  );

const fieldErrors = (error: z.ZodError) => z.flattenError(error).fieldErrors;

export const actions = {
  signIn: async (event) => {
    const data = await event.request.formData();

    const values = {
      identifier: field(data, "identifier"),
      password: field(data, "password"),
    };

    const parsed = signInSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        errors: fieldErrors(parsed.error),
        values: { identifier: values.identifier },
      } satisfies AuthFormState);
    }

    const sent = await send(event, "/api/login", values);

    if (!sent.ok) {
      return fail(503, { error: SIGN_IN_DOWN } satisfies AuthFormState);
    }

    const response = sent.value;

    if (response.status === 429) {
      const payload = await payloadOf(response);

      return fail(429, {
        error: payload?.message ?? THROTTLED,
        values: { identifier: values.identifier },
      } satisfies AuthFormState);
    }

    if (response.status === 403) {
      const payload = await payloadOf(response);
      const unverified = payload?.code === "EMAIL_NOT_VERIFIED";
      let message = INVALID;

      if (unverified) {
        message = payload?.message ?? UNVERIFIED;
      } else if (payload?.code === "ACCOUNT_DEACTIVATED") {
        message = payload.message ?? DEACTIVATED;
      }

      return fail(403, {
        emailNotVerified: unverified,
        error: message,
        values: { identifier: values.identifier },
      } satisfies AuthFormState);
    }

    if (!response.ok) {
      const payload = await payloadOf(response);

      return fail(401, {
        error: payload?.message ?? INVALID,
        values: { identifier: values.identifier },
      } satisfies AuthFormState);
    }

    applyAuthCookies(event, response);

    return redirect(303, "/dashboard");
  },

  signUp: async (event) => {
    const data = await event.request.formData();
    const accepted = field(data, "acceptTerms");

    const values = {
      acceptTerms: accepted === "true" || accepted === "on",
      address: field(data, "address"),
      companyName: field(data, "companyName"),
      contactName: field(data, "contactName"),
      email: field(data, "email"),
      industry: field(data, "industry"),
      password: field(data, "password"),
    };

    const parsed = signUpSchema.safeParse(values);

    if (!parsed.success) {
      const safe = {
        address: values.address,
        companyName: values.companyName,
        contactName: values.contactName,
        email: values.email,
        industry: values.industry,
      };

      return fail(400, {
        errors: fieldErrors(parsed.error),
        values: safe,
      } satisfies AuthFormState);
    }

    const payload = {
      address: parsed.data.address,
      companyName: parsed.data.companyName,
      contactName: parsed.data.contactName,
      email: parsed.data.email,
      industry: parsed.data.industry,
      password: parsed.data.password,
    };

    const sent = await send(event, "/api/signup/employer", payload);

    if (!sent.ok) {
      return fail(503, { error: SIGN_UP_DOWN } satisfies AuthFormState);
    }

    const response = sent.value;

    if (response.status === 429) {
      return fail(429, { error: THROTTLED } satisfies AuthFormState);
    }

    if (!response.ok) {
      const body = await payloadOf(response);

      return fail(response.status, {
        error:
          response.status === 422
            ? "An account with this email already exists."
            : (body?.message ?? SIGN_UP_FAILED),
      } satisfies AuthFormState);
    }

    applyAuthCookies(event, response);

    return {
      accountCreated: true,
      status: "Account created. Check your email for a verification link.",
    } satisfies AuthFormState;
  },

  resend: async (event) => {
    const data = await event.request.formData();
    const identifier = field(data, "identifier");

    if (!identifier) {
      return fail(400, {
        error: "Enter your email or student number.",
      } satisfies AuthFormState);
    }

    const sent = await send(event, "/api/resend-verification", { identifier });

    if (!sent.ok) {
      return fail(503, {
        error: "The verification service is unavailable. Try again.",
      } satisfies AuthFormState);
    }

    if (sent.value.status === 429) {
      return fail(429, {
        error: "Too many requests. Wait a moment and try again.",
      } satisfies AuthFormState);
    }

    return {
      status: "If the account needs verification, an email is on the way.",
    } satisfies AuthFormState;
  },

  signOut: async (event) => {
    const signedOut = await runServerEffect(
      Effect.tryPromise({
        catch: (cause) => new AuthServiceFailure({ cause }),
        try: async () =>
          await auth.api.signOut({
            asResponse: true,
            headers: event.request.headers,
          }),
      })
    );

    if (!signedOut.ok || !signedOut.value.ok) {
      return fail(503, {
        error: "Could not sign out. Try again.",
      } satisfies AuthFormState);
    }

    applyAuthCookies(event, signedOut.value);

    return redirect(303, "/");
  },
} satisfies Actions;
