import { issueRecovery } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Cookies } from "@sveltejs/kit";
import { Schema } from "effect";

import { sendMail } from "#lib/mail.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  humanizeError,
  humanizeFieldErrors,
} from "#lib/server/error-message.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import { settle } from "#lib/settle.ts";
import { ENV } from "@/env.server";
import { auth } from "@/services";

import type { Actions, PageServerLoad } from "./$types";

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

const applyCookieAttribute = (state: CookieState, rawAttribute: string) => {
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
    state = applyCookieAttribute(state, attribute);
  }

  cookies.set(name, value, {
    httpOnly: true,
    maxAge: state.maxAge,
    path: state.path,
    sameSite: state.sameSite,
    secure: state.secure,
  });
};

const passwordSchema = Schema.Struct({
  confirmPassword: Schema.String,
  currentPassword: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  newPassword: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

const passwordFieldLabels = {
  currentPassword: "Enter your current password.",
  newPassword: "Enter a new password.",
} satisfies Record<string, string>;

const passwordFieldOrder = [
  "currentPassword",
  "newPassword",
  "confirmPassword",
] as const;

interface PasswordValues {
  confirmPassword: string;
  currentPassword: string;
  newPassword: string;
}

const passwordsMismatch = (values: PasswordValues) =>
  values.newPassword !== "" && values.newPassword !== values.confirmPassword;

const failWithPasswordErrors = (cause: unknown, values: PasswordValues) => {
  const fieldErrors = humanizeFieldErrors(cause, passwordFieldLabels);

  if (passwordsMismatch(values)) {
    fieldErrors["confirmPassword"] = "The new passwords do not match.";
  }

  const sentences = passwordFieldOrder.flatMap((field) => {
    const sentence = fieldErrors[field];

    return sentence === undefined || sentence === "" ? [] : [sentence];
  });

  return fail(400, {
    error: sentences.join(" ") || humanizeError(cause),
    fieldErrors,
  });
};

export const load = (async ({ parent }) => {
  const { actor, user } = await parent();

  return { role: actor.role, user };
}) satisfies PageServerLoad;

const recover = async (headers: Headers, formData: FormData) => {
  const { actor } = await requireAdmin(headers);
  const password = formData.get("adminPassword");
  const email = textOf(formData, "recoveryEmail");

  if (
    password instanceof File ||
    password === null ||
    password === "" ||
    email === ""
  ) {
    return fail(400, {
      error: "Enter your current password and the recovery email.",
    });
  }

  const verified = await settle(
    async () => await auth.api.verifyPassword({ headers, body: { password } })
  );

  if (!verified.ok || !verified.value.status) {
    return fail(403, {
      error: "Check your current password and try again.",
      fieldErrors: { adminPassword: "Enter your current password." },
    });
  }

  const issued = await runServerEffect(issueRecovery({ actor, email }));

  if (!issued.ok) {
    return fail(500, { error: "Recovery could not start. Try again later." });
  }

  if (!issued.value) {
    return fail(400, {
      error: "Choose an active school account with a verified email.",
      fieldErrors: {
        recoveryEmail: "This account is ineligible for assisted recovery.",
      },
    });
  }

  const recovery = issued.value;
  const url = new URL("/reset-password?assisted=1", ENV.BETTER_AUTH_URL);

  const sent = await settle(
    async () =>
      await sendMail({
        to: recovery.email,
        subject: "Replace your temporary Catalyst password",
        text: `Your school started account recovery. Open ${url.href} and enter this temporary password within 15 minutes:\n\n${recovery.temporaryPassword}\n\nChoose a permanent password before signing in. If you did not request help, contact your school.`,
      })
  );

  if (!sent.ok) {
    return fail(503, {
      error: "The recovery email could not be sent. Try again later.",
    });
  }

  return { recovered: recovery.email };
};

export const actions = {
  default: async ({ cookies, request }) => {
    await requireAdmin(request.headers);

    const formData = await request.formData();

    if (formData.get("intent") === "recovery") {
      return await recover(request.headers, formData);
    }

    const fields: PasswordValues = {
      confirmPassword: textOf(formData, "confirmPassword"),
      currentPassword: textOf(formData, "currentPassword"),
      newPassword: textOf(formData, "newPassword"),
    };

    const decoded = await runServerEffect(
      Schema.decodeEffect(passwordSchema, { errors: "all" })(fields)
    );

    if (!decoded.ok) {
      return failWithPasswordErrors(decoded.error, fields);
    }

    if (passwordsMismatch(fields)) {
      return failWithPasswordErrors(undefined, fields);
    }

    const changed = await settle(
      async () =>
        await auth.api.changePassword({
          returnHeaders: true,
          body: {
            currentPassword: fields.currentPassword,
            newPassword: fields.newPassword,
            revokeOtherSessions: true,
          },
          headers: request.headers,
        })
    );

    if (!changed.ok) {
      return fail(400, { error: appErrorMessage(changed.error) });
    }

    for (const header of changed.value.headers.getSetCookie()) {
      forwardCookie(cookies, header);
    }

    setFlash(
      cookies,
      "Password changed. Sign in with the new password from now on. Other sessions were signed out.",
      { title: "Password changed" }
    );

    return redirect(307, "/admin/settings/security");
  },
} satisfies Actions;
