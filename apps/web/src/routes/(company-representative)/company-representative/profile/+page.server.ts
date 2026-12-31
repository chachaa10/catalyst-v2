import {
  getRepresentativeCompanyProfile,
  updateCompanyProfile,
  updateCompanyProfileSchema,
} from "@catalyst-v2/core/organizations";
import type { UpdateCompanyProfileInput } from "@catalyst-v2/core/organizations";
import { fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  loadRoleProfile,
  roleProfileActions,
} from "#lib/features/users/account/role-profile-route.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { readImageUpload } from "#lib/server/upload.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface RepresentativeProfile {
  contactEmail: string;
  contactPhone: string;
  description: string | null;
  logoFileSlug: string | null;
  website: string | null;
}

interface ProfileChange {
  after: string;
  before: string;
  label: string;
}

const profileLabels = {
  contactEmail: "Public contact email",
  contactPhone: "Public contact phone",
  description: "Description",
  logo: "Company logo",
  website: "Website",
};

const actionFailure = (
  cause: unknown,
  fallbackStatus: number,
  labels?: Record<string, string>
) => {
  const failure = diagnose(cause, labels);

  return fail(failure.status ?? fallbackStatus, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
  });
};

const profileFormFrom = async (body: FormData) => {
  const logo = await readImageUpload(body.get("logo"), {
    maxBytes: 524_288,
  });

  if (logo.problem !== undefined) {
    return { message: logo.problem, ok: false as const };
  }

  const removeLogo = body.has("removeLogo");

  if (logo.file !== undefined && removeLogo) {
    return {
      message: "Choose a new logo or remove the current logo, not both.",
      ok: false as const,
    };
  }

  const profile: UpdateCompanyProfileInput["profile"] = {
    contactEmail: textOf(body, "contactEmail"),
    contactPhone: textOf(body, "contactPhone"),
    description: textOf(body, "description"),
    removeLogo,
    website: textOf(body, "website"),
  };

  if (logo.file === undefined) {
    return { ok: true as const, profile };
  }

  return {
    ok: true as const,
    profile: {
      ...profile,
      logo: logo.file.base64,
      logoFileName: logo.file.fileName,
      logoMimeType: logo.file.mimeType,
    },
  };
};

const logoChange = (
  before: RepresentativeProfile,
  after: UpdateCompanyProfileInput["profile"]
) => {
  if (after.logo !== undefined) {
    return {
      after: "Updated",
      before: before.logoFileSlug === null ? "" : "Current logo",
      label: "Company logo",
    };
  }

  if (after.removeLogo === true && before.logoFileSlug !== null) {
    return {
      after: "",
      before: "Current logo",
      label: "Company logo",
    };
  }

  return null;
};

const profileChanges = (
  before: RepresentativeProfile,
  after: UpdateCompanyProfileInput["profile"]
) => {
  const changes: ProfileChange[] = [
    {
      after: after.description ?? before.description ?? "",
      before: before.description ?? "",
      label: "Description",
    },
    {
      after: after.website ?? before.website ?? "",
      before: before.website ?? "",
      label: "Website",
    },
    {
      after: after.contactEmail ?? before.contactEmail,
      before: before.contactEmail,
      label: "Public contact email",
    },
    {
      after: after.contactPhone ?? before.contactPhone,
      before: before.contactPhone,
      label: "Public contact phone",
    },
  ].filter((change) => change.before !== change.after);

  const logo = logoChange(before, after);

  if (logo === null) {
    return changes;
  }

  return [...changes, logo];
};

const profileMessage = (changes: readonly ProfileChange[]) => {
  if (changes.length === 0) {
    return "Public company profile checked. No fields changed.";
  }

  return `Public company profile updated: ${changes.map((change) => change.label).join(", ")}.`;
};

const updateCompanyProfileAction = async (
  body: FormData,
  companyId: string
) => {
  const parsed = await profileFormFrom(body);

  if (!parsed.ok) {
    return fail(400, {
      error: parsed.message,
      fieldErrors: { logo: parsed.message },
    });
  }

  const decoded = await runServerEffect(
    Schema.decodeEffect(updateCompanyProfileSchema)({
      companyId,
      profile: parsed.profile,
    })
  );

  if (!decoded.ok) {
    return actionFailure(decoded.error, 400, profileLabels);
  }

  return { decoded: decoded.value };
};

export const load = (async ({ locals }) => {
  const base = await loadRoleProfile(locals, "company_representative");

  const { actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await runServerEffect(
    getRepresentativeCompanyProfile({ actor })
  );

  return {
    ...base,
    company: result.ok ? result.value : null,
  };
}) satisfies PageServerLoad;

const defaultActions = roleProfileActions("company_representative");

export const actions = {
  ...defaultActions,
  updateCompany: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const current = await runServerEffect(
      getRepresentativeCompanyProfile({ actor })
    );

    if (!current.ok) {
      return actionFailure(current.error, 500);
    }

    if (current.value === null) {
      return fail(403, {
        error: "No represented company is available.",
        fieldErrors: {},
      });
    }

    const prepared = await updateCompanyProfileAction(
      await request.formData(),
      current.value.companyId
    );

    if (!("decoded" in prepared)) {
      return prepared;
    }

    const { decoded } = prepared;

    const result = await runServerEffect(
      updateCompanyProfile({
        actor,
        companyId: decoded.companyId,
        profile: decoded.profile,
      })
    );

    if (!result.ok) {
      return actionFailure(result.error, 500, profileLabels);
    }

    const changes = profileChanges(current.value, decoded.profile);

    return {
      changes,
      message: profileMessage(changes),
      ok: true,
    };
  },
} satisfies Actions;
