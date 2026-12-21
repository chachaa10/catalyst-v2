import { getActor } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, Cookies, ServerLoad } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { forgotPasswordSchema } from "#lib/auth/forms.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

const signedUserSchema = Schema.Struct({
  user: Schema.Struct({
    emailVerified: Schema.optional(Schema.Boolean),
    id: Schema.String,
  }),
});

type SameSite = "lax" | "none" | "strict";

interface CookieState {
  maxAge: number;
  path: string;
  sameSite: SameSite;
  secure: boolean;
}

const defaultCookieState: CookieState = {
  maxAge: 60 * 60 * 24 * 7,
  path: "/",
  sameSite: "lax",
  secure: false,
};

const valueOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

const applyAttribute = (state: CookieState, rawAttribute: string) => {
  const attribute = rawAttribute.trim();
  const lowered = attribute.toLowerCase();

  if (lowered.startsWith("max-age=")) {
    const parsed = Number(lowered.slice("max-age=".length));

    const maxAge =
      Number.isFinite(parsed) && parsed >= 0 ? parsed : state.maxAge;

    return { ...state, maxAge };
  }

  if (lowered.startsWith("path=")) {
    return { ...state, path: attribute.slice("path=".length) || "/" };
  }

  if (lowered === "samesite=strict") {
    return { ...state, sameSite: "strict" as const };
  }

  if (lowered === "samesite=none") {
    return { ...state, sameSite: "none" as const };
  }

  if (lowered === "secure") {
    return { ...state, secure: true };
  }

  return state;
};

const forwardCookie = (cookies: Cookies, header: string) => {
  const [pair = "", ...attributes] = header.split(";");
  const separator = pair.indexOf("=");
  const name = separator === -1 ? "" : pair.slice(0, separator).trim();
  const rawValue = separator === -1 ? "" : pair.slice(separator + 1).trim();

  const value = rawValue
    .replaceAll("%2F", "/")
    .replaceAll("%2f", "/")
    .replaceAll("%3D", "=")
    .replaceAll("%3d", "=")
    .replaceAll("%2B", "+");

  if (!name) {
    return;
  }

  let state = defaultCookieState;

  for (const attribute of attributes) {
    state = applyAttribute(state, attribute);
  }

  cookies.set(name, value, {
    httpOnly: true,
    maxAge: state.maxAge,
    path: state.path,
    sameSite: state.sameSite,
    secure: state.secure,
  });
};

const authErrorSchema = Schema.Struct({
  code: Schema.optional(Schema.String),
});

interface LoginFieldErrors {
  email?: string;
  password?: string;
}

const loginFields = (input: { email: string; password: string }) => {
  const decoded = Schema.decodeResult(forgotPasswordSchema.fields.email)(
    input.email
  );

  const validEmail = decoded._tag === "Success" ? decoded.success : null;
  const errors: LoginFieldErrors = {};

  if (validEmail === null) {
    errors.email = "Enter a valid email address.";
  }

  if (input.password.length === 0) {
    errors.password = "Enter your password.";
  }

  if (validEmail === null) {
    return { _tag: "invalid" as const, errors };
  }

  if (errors.password !== undefined) {
    return { _tag: "invalid" as const, errors };
  }

  return { _tag: "valid" as const, email: validEmail };
};

const signInFailure = async (email: string, response: Response) => {
  if (response.status === 429) {
    return fail(429, {
      email,
      error: "Too many requests. Wait a moment and try again.",
      errors: undefined,
    });
  }

  const body = await settle(async () => {
    const parsed: unknown = await response.json();

    return parsed;
  });

  const decoded = body.ok
    ? Schema.decodeUnknownOption(authErrorSchema)(body.value)
    : Option.none();

  const code = Option.getOrNull(decoded)?.code ?? null;

  if (response.status === 403 && code === "EMAIL_NOT_VERIFIED") {
    return fail(403, {
      email,
      error: "Verify your email, then sign in again.",
      errors: undefined,
    });
  }

  return fail(401, {
    email,
    error: "The email or password is not correct.",
    errors: undefined,
  });
};

export const load: ServerLoad = async ({ locals, url }) => {
  const { session } = locals;

  if (session && session.user.emailVerified) {
    const loaded = await runServerEffect(getActor({ userId: session.user.id }));

    if (loaded.ok && loaded.value !== null) {
      redirect(303, roleHomeFor(loaded.value.role));
    }
  }

  return {
    reset: url.searchParams.get("reset") === "1",
    verify:
      url.searchParams.get("verify") === "1" ||
      (session !== null && !session.user.emailVerified),
  };
};

export const actions = {
  default: async ({ cookies, request }) => {
    const formData = await request.formData();
    const email = textOf(formData, "email");
    const password = valueOf(formData, "password");

    const fields = loginFields({ email, password });

    if (fields._tag === "invalid") {
      return fail(400, { email, error: undefined, errors: fields.errors });
    }

    const signed = await settle(
      async () =>
        await auth.api.signInEmail({
          asResponse: true,
          body: { email: fields.email, password },
          headers: request.headers,
        })
    );

    if (!signed.ok) {
      return fail(503, {
        email,
        error: "Sign-in is unavailable. Try again later.",
        errors: undefined,
      });
    }

    if (!signed.value.ok) {
      return await signInFailure(email, signed.value);
    }

    const body = await settle(async () => {
      const parsed: unknown = await signed.value.json();

      return parsed;
    });

    const decoded = body.ok
      ? await runServerEffect(
          Schema.decodeUnknownEffect(signedUserSchema)(body.value)
        )
      : { ok: false as const };

    if (!decoded.ok) {
      return fail(401, {
        email,
        error: "The email or password is not correct.",
        errors: undefined,
      });
    }

    if (decoded.value.user.emailVerified !== true) {
      return fail(403, {
        email,
        error: "Verify your email, then sign in again.",
        errors: undefined,
      });
    }

    const loaded = await runServerEffect(
      getActor({ userId: decoded.value.user.id })
    );

    if (!loaded.ok || loaded.value === null) {
      return fail(403, {
        email,
        error: "This account has no role in Catalyst.",
        errors: undefined,
      });
    }

    for (const header of signed.value.headers.getSetCookie()) {
      forwardCookie(cookies, header);
    }

    return redirect(303, roleHomeFor(loaded.value.role));
  },
} satisfies Actions;
