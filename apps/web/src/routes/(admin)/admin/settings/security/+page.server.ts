import {
  PASSWORD_POLICY_MESSAGE,
  isPasswordValid,
} from "@catalyst-v2/auth/password-policy";
import { issueRecovery } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import { Predicate, Schema } from "effect";

import { textOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  humanizeError,
  humanizeFieldErrors,
} from "#lib/server/error-message.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import {
  forwardSetCookieHeaders,
  readBackupCodes,
  readMfaOverview,
  verifyAdminReauth,
} from "#lib/server/mfa.server.ts";
import {
  readSecurityPage,
  revokeOtherSessionsFromForm,
  revokeSessionFromForm,
} from "#lib/server/security/account-security.server.ts";
import { settle } from "#lib/settle.ts";
import { auth, db } from "@/services";

import type { Actions, PageServerLoad } from "./$types";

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

type PasswordValues = Schema.Schema.Type<typeof passwordSchema>;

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
    formName: "changePassword",
  });
};

export const load = (async ({ locals, parent }) => {
  const { actor, user } = await parent();

  const currentSessionToken = locals.session?.session.token ?? "";

  const deferred = (async () => {
    const [mfa, security] = await Promise.all([
      readMfaOverview({
        database: db,
        role: actor.role,
        twoFactorEnabled: false,
        userId: actor.userId,
      }),
      readSecurityPage({
        actor,
        currentSessionToken,
      }),
    ]);

    return { mfa, security };
  })();

  return { role: actor.role, user, deferred };
}) satisfies PageServerLoad;

const mapReauthFields = (
  fieldErrors: Record<string, string>,
  names: { code: string; password: string }
) => {
  const mapped: Record<string, string> = {};

  if (fieldErrors["password"] !== undefined) {
    mapped[names.password] = fieldErrors["password"];
  }

  if (fieldErrors["code"] !== undefined) {
    mapped[names.code] = fieldErrors["code"];
  }

  return mapped;
};

const formStringOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return Predicate.isString(value) ? value : "";
};

const recover = async (headers: Headers, formData: FormData) => {
  const { actor } = await requireAdmin(headers);
  const password = formStringOf(formData, "adminPassword");
  const totpCode = textOf(formData, "totpCode");
  const email = textOf(formData, "recoveryEmail");

  const missing: Record<string, string> = {};

  if (password === "") {
    missing["adminPassword"] = "Enter your current password.";
  }

  if (totpCode === "") {
    missing["totpCode"] = "Enter the current code from your authenticator app.";
  }

  if (email === "") {
    missing["recoveryEmail"] = "Enter the account email.";
  }

  if (Object.keys(missing).length > 0) {
    return fail(400, {
      error: Object.values(missing).join(" ") || "Enter the recovery details.",
      fieldErrors: missing,
      formName: "assistedRecovery",
    });
  }

  const verified = await verifyAdminReauth({
    code: totpCode,
    headers,
    password,
  });

  if (!verified.ok) {
    return fail(verified.failure.status, {
      error: verified.failure.error,
      fieldErrors: mapReauthFields(verified.failure.fieldErrors, {
        code: "totpCode",
        password: "adminPassword",
      }),
      formName: "assistedRecovery",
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
      formName: "assistedRecovery",
    });
  }

  return { recovered: issued.value.email };
};

export const actions = {
  revokeOtherSessions: async ({ cookies, locals, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const outcome = await revokeOtherSessionsFromForm({
      actor,
      currentSessionToken: locals.session?.session.token ?? "",
      intent: "revokeOthers",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setFlash(cookies, outcome.value.saved.text, {
      title: outcome.value.saved.title,
      tone: "success",
    });

    return redirect(303, "/admin/settings/security");
  },
  revokeSession: async ({ cookies, locals, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const outcome = await revokeSessionFromForm({
      actor,
      currentSessionToken: locals.session?.session.token ?? "",
      formData: await request.formData(),
      intent: "revokeSession",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setFlash(cookies, outcome.value.saved.text, {
      title: outcome.value.saved.title,
      tone: "success",
    });

    return redirect(303, "/admin/settings/security");
  },
  recoveryCodes: async ({ request }) => {
    const { user } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const intent = textOf(formData, "intent");
    const password = textOf(formData, "currentPassword");
    const totpCode = textOf(formData, "totpCode");
    const fieldErrors: Record<string, string> = {};

    if (password === "") {
      fieldErrors["currentPassword"] = "Enter your current password.";
    }

    if (totpCode === "") {
      fieldErrors["totpCode"] =
        "Enter the current code from your authenticator app.";
    }

    if (Object.keys(fieldErrors).length > 0) {
      return fail(400, {
        error: Object.values(fieldErrors).join(" "),
        fieldErrors,
        formName: "recoveryCodes",
        recoveryCodes: undefined,
        recoveryIntent: intent,
        replaced: false,
      });
    }

    const verified = await verifyAdminReauth({
      code: totpCode,
      headers: request.headers,
      password,
    });

    if (!verified.ok) {
      return fail(verified.failure.status, {
        error: verified.failure.error,
        fieldErrors: mapReauthFields(verified.failure.fieldErrors, {
          code: "totpCode",
          password: "currentPassword",
        }),
        formName: "recoveryCodes",
        recoveryCodes: undefined,
        recoveryIntent: intent,
        replaced: false,
      });
    }

    if (intent === "regenerate") {
      const generated = await settle(
        async () =>
          await auth.api.generateBackupCodes({
            body: { password },
            headers: request.headers,
          })
      );

      if (!generated.ok) {
        return fail(400, {
          error: "We could not replace your recovery codes. Try again.",
          fieldErrors: {},
          formName: "recoveryCodes",
          recoveryCodes: undefined,
          recoveryIntent: intent,
          replaced: false,
        });
      }

      return {
        error: undefined,
        fieldErrors: {},
        recoveryCodes: generated.value.backupCodes,
        recoveryIntent: intent,
        replaced: true,
      };
    }

    return {
      error: undefined,
      fieldErrors: {},
      recoveryCodes: await readBackupCodes(user.id),
      recoveryIntent: "view",
      replaced: false,
    };
  },
  save: async ({ cookies, request }) => {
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

    if (!isPasswordValid(fields.newPassword)) {
      return fail(400, {
        error: PASSWORD_POLICY_MESSAGE,
        fieldErrors: { newPassword: PASSWORD_POLICY_MESSAGE },
        formName: "changePassword",
      });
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

    forwardSetCookieHeaders(cookies, changed.value.headers.getSetCookie());

    setFlash(
      cookies,
      "Password changed. Sign in with the new password from now on. Other sessions were signed out.",
      { title: "Password changed" }
    );

    return redirect(307, "/admin/settings/security");
  },
} satisfies Actions;
