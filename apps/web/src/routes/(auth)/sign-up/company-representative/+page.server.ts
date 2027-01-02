import { PASSWORD_POLICY_MESSAGE } from "@catalyst-v2/auth/password-policy";
import {
  activateUser,
  acknowledgeTerms,
  deleteUser,
  hasUserWithEmail,
  userSlugById,
} from "@catalyst-v2/core/identity";
import { registerEmployer } from "@catalyst-v2/core/organizations";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { Schema } from "effect";

import type { SignUpInput } from "#lib/auth/forms.ts";
import { signUpSchema } from "#lib/auth/forms.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  invalidateRequestTerms,
  loadRequestTerms,
} from "#lib/server/request-identity.server.ts";
import { settle } from "#lib/settle.ts";
import { auth, db } from "@/services";

const signedUserSchema = Schema.Struct({
  user: Schema.Struct({ id: Schema.String }),
});

const CREATION_FAILED = "We could not create the account. Try again later.";

const DUPLICATE_EMAIL_MESSAGE =
  "We could not create an account with this email. Sign in if you already have one, or use another email.";

const COMPANY_FAILED =
  "We could not create the company record. Try again later.";

const valueOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

const removeOrphanUser = async (userId: string) => {
  await settle(async () => {
    await deleteUser(db, userId);
  });
};

const recordSignupTerms = async (input: {
  companyId: string;
  userId: string;
}) => {
  const user = await settle(async () => await userSlugById(db, input.userId));

  if (!user.ok || user.value === null) {
    return;
  }

  const state = await loadRequestTerms(input.userId);

  if (!state.ok || state.value.hold === null) {
    return;
  }

  const acknowledged = await runServerEffect(
    acknowledgeTerms({
      actor: {
        assignmentId: user.value,
        role: "company_representative",
        scopeId: input.companyId,
        scopeType: "company",
        userId: input.userId,
      },
      requestId: `company-signup:${input.userId}`,
      token: state.value.hold.token,
    })
  );

  if (acknowledged.ok) {
    invalidateRequestTerms(input.userId);
  }
};

const signupFieldErrors = (input: SignUpInput) => ({
  acceptTerms: input.acceptTerms
    ? undefined
    : "Accept the Terms and Conditions to continue.",
  address:
    Schema.decodeResult(signUpSchema.fields.address)(input.address)._tag ===
    "Failure"
      ? "Enter the office address, including city."
      : undefined,
  companyName:
    Schema.decodeResult(signUpSchema.fields.companyName)(input.companyName)
      ._tag === "Failure"
      ? "Enter the company name."
      : undefined,
  contactName:
    Schema.decodeResult(signUpSchema.fields.contactName)(input.contactName)
      ._tag === "Failure"
      ? "Enter the contact person name."
      : undefined,
  email:
    Schema.decodeResult(signUpSchema.fields.email)(input.email)._tag ===
    "Failure"
      ? "Enter a valid work email address."
      : undefined,
  industry:
    Schema.decodeResult(signUpSchema.fields.industry)(input.industry)._tag ===
    "Failure"
      ? "Enter the company industry."
      : undefined,
  password:
    Schema.decodeResult(signUpSchema.fields.password)(input.password)._tag ===
    "Failure"
      ? PASSWORD_POLICY_MESSAGE
      : undefined,
});

export const load: ServerLoad = ({ locals }) => {
  if (locals.session) {
    redirect(307, "/");
  }

  return {};
};

export const actions = {
  default: async ({ request }) => {
    const formData = await request.formData();

    const values = {
      acceptTerms: formData.get("acceptTerms") === "on",
      address: textOf(formData, "address"),
      companyName: textOf(formData, "companyName"),
      contactName: textOf(formData, "contactName"),
      email: textOf(formData, "email"),
      industry: textOf(formData, "industry"),
    };

    const password = valueOf(formData, "password");

    const errors = signupFieldErrors({ ...values, password });

    if (Object.values(errors).some((entry) => entry !== undefined)) {
      return fail(400, { error: undefined, errors, sent: false, values });
    }

    const existingUser = await settle(
      async () => await hasUserWithEmail(db, values.email)
    );

    if (!existingUser.ok) {
      return fail(503, {
        error: CREATION_FAILED,
        errors: undefined,
        sent: false,
        values,
      });
    }

    if (existingUser.value) {
      return fail(422, {
        error: undefined,
        errors: {
          acceptTerms: undefined,
          address: undefined,
          companyName: undefined,
          contactName: undefined,
          email: DUPLICATE_EMAIL_MESSAGE,
          industry: undefined,
          password: undefined,
        },
        sent: false,
        values,
      });
    }

    const signedUp = await settle(
      async () =>
        await auth.api.signUpEmail({
          asResponse: true,
          body: { email: values.email, name: values.contactName, password },
          headers: request.headers,
        })
    );

    if (!signedUp.ok) {
      return fail(503, {
        error: CREATION_FAILED,
        errors: undefined,
        sent: false,
        values,
      });
    }

    if (!signedUp.value.ok) {
      if (signedUp.value.status === 422) {
        return fail(422, {
          error: undefined,
          errors: {
            acceptTerms: undefined,
            address: undefined,
            companyName: undefined,
            contactName: undefined,
            email: DUPLICATE_EMAIL_MESSAGE,
            industry: undefined,
            password: undefined,
          },
          sent: false,
          values,
        });
      }

      return fail(503, {
        error: CREATION_FAILED,
        errors: undefined,
        sent: false,
        values,
      });
    }

    const body = await settle(async () => {
      const parsed: unknown = await signedUp.value.json();

      return parsed;
    });

    const decoded = body.ok
      ? await runServerEffect(
          Schema.decodeUnknownEffect(signedUserSchema)(body.value)
        )
      : { ok: false as const };

    if (!decoded.ok) {
      return fail(503, {
        error: CREATION_FAILED,
        errors: undefined,
        sent: false,
        values,
      });
    }

    const userId = decoded.value.user.id;

    const activated = await settle(async () => await activateUser(db, userId));

    if (!activated.ok || !activated.value) {
      await removeOrphanUser(userId);

      return fail(503, {
        error: CREATION_FAILED,
        errors: undefined,
        sent: false,
        values,
      });
    }

    const registered = await runServerEffect(
      registerEmployer({
        company: {
          address: values.address,
          contactEmail: values.email,
          contactName: values.contactName,
          description: "",
          industry: values.industry,
          name: values.companyName,
          website: null,
        },
        userId,
      })
    );

    if (!registered.ok) {
      await removeOrphanUser(userId);

      if (appErrorStatus(registered.error) === 409) {
        return fail(409, {
          error: appErrorMessage(registered.error),
          errors: {
            acceptTerms: undefined,
            address: undefined,
            companyName: "This company is already registered at that address.",
            contactName: undefined,
            email: undefined,
            industry: undefined,
            password: undefined,
          },
          sent: false,
          values,
        });
      }

      return fail(503, {
        error: COMPANY_FAILED,
        errors: undefined,
        sent: false,
        values,
      });
    }

    await recordSignupTerms({
      companyId: registered.value.companyId,
      userId,
    });

    return redirect(303, "/login?verify=1");
  },
} satisfies Actions;
