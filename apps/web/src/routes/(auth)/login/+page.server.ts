import { getActor } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, Cookies, ServerLoad } from "@sveltejs/kit";
import { Schema } from "effect";

import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";
import { runtime } from "#lib/server/runtime.server.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

const signedUserSchema = Schema.Struct({
  user: Schema.Struct({ id: Schema.String }),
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
    return { ...state, path: attribute.slice("Path=".length) || "/" };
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

export const load: ServerLoad = async ({ locals, url }) => {
  const { session } = locals;

  if (session) {
    const loaded = await settle(
      async () =>
        await runtime.runPromise(getActor({ userId: session.user.id }))
    );

    if (loaded.ok && loaded.value !== null) {
      redirect(307, roleHomeFor(loaded.value.role));
    }
  }

  return {
    reset: url.searchParams.get("reset") === "1",
    verify: url.searchParams.get("verify") === "1",
  };
};

export const actions = {
  default: async ({ cookies, request }) => {
    const formData = await request.formData();
    const email = textOf(formData, "email");
    const password = textOf(formData, "password");

    if (!email || !password) {
      return fail(400, { error: "Enter your email and password.", email });
    }

    const signed = await settle(
      async () =>
        await auth.api.signInEmail({
          body: { email, password },
          asResponse: true,
        })
    );

    if (!signed.ok || !signed.value.ok) {
      return fail(401, {
        error: "The email or password is not correct.",
        email,
      });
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
      return fail(403, {
        error: "This account has no role in Catalyst.",
        email,
      });
    }

    for (const header of signed.value.headers.getSetCookie()) {
      forwardCookie(cookies, header);
    }

    const loaded = await settle(
      async () =>
        await runtime.runPromise(getActor({ userId: decoded.value.user.id }))
    );

    if (!loaded.ok || loaded.value === null) {
      return fail(403, {
        error: "This account has no role in Catalyst.",
        email,
      });
    }

    return redirect(307, roleHomeFor(loaded.value.role));
  },
} satisfies Actions;
