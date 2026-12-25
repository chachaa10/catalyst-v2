import { Buffer } from "node:buffer";

import {
  DocumentValidationError,
  storeCompanyLogo,
} from "@core/modules/documents/documents.public";
import { updateCompanyProfileSchema } from "@core/modules/organizations/organizations.contract";
import type { UpdateCompanyProfileInput } from "@core/modules/organizations/organizations.contract";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { authorizeOrganizations } from "./authorize";
import { recordOrganizationAudits } from "./organization-events";
import {
  organizationsDatabaseError,
  organizationsValidationError,
} from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

interface CompanyProfilePatch {
  contactEmail?: string;
  contactPhone?: string;
  description?: string;
  logoFileId?: string | null;
  website?: string;
}

export const updateCompanyProfile = Effect.fn(
  "organizations.updateCompanyProfile"
)(function* updateCompanyProfile(input: {
  actor: Actor;
  companyId: string;
  profile: UpdateCompanyProfileInput["profile"];
}) {
  yield* authorizeOrganizations({
    action: "update",
    actor: input.actor,
    resource: "company",
    targetId: input.companyId,
    targetType: "company",
  });

  const decoded = yield* Schema.decodeEffect(updateCompanyProfileSchema)({
    companyId: input.companyId,
    profile: input.profile,
  }).pipe(
    Effect.mapError(() => organizationsValidationError("profile_invalid"))
  );

  const { profile } = decoded;
  const logo = profile.logo?.trim() ?? "";

  if (logo.length > 0 && profile.removeLogo === true) {
    return yield* organizationsValidationError("profile_invalid");
  }

  const logoBytes =
    logo.length === 0 ? null : new Uint8Array(Buffer.from(logo, "base64"));

  const repository = yield* OrganizationsRepository;

  return yield* inOrganizationsTransaction(
    "update_company_profile",
    Effect.gen(function* updateCompanyProfileEffect() {
      let logoFileId: string | null | undefined;

      if (profile.removeLogo === true) {
        logoFileId = null;
      } else if (logoBytes !== null) {
        const stored = yield* storeCompanyLogo({
          actor: input.actor,
          bytes: logoBytes,
          companyId: input.companyId,
          fileName: profile.logoFileName?.trim() ?? "logo.jpg",
          mimeType: profile.logoMimeType ?? "image/jpeg",
          sizeBytes: logoBytes.byteLength,
        }).pipe(
          Effect.mapError((cause) =>
            cause instanceof DocumentValidationError
              ? organizationsValidationError("profile_invalid")
              : organizationsDatabaseError("update_company_profile", cause)
          )
        );

        logoFileId = stored.id;
      }

      const patch: CompanyProfilePatch = {};

      if (profile.contactEmail !== undefined) {
        patch.contactEmail = profile.contactEmail.trim().toLowerCase();
      }

      if (profile.contactPhone !== undefined) {
        patch.contactPhone = profile.contactPhone.trim();
      }

      if (profile.description !== undefined) {
        patch.description = profile.description.trim();
      }

      if (profile.website !== undefined) {
        patch.website = profile.website.trim();
      }

      if (logoFileId !== undefined) {
        patch.logoFileId = logoFileId;
      }

      const now = yield* DateTime.nowAsDate;

      const outcome = yield* repository.updateCompanyProfile({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        companyId: decoded.companyId,
        now,
        profile: patch,
      });

      yield* recordOrganizationAudits(
        outcome.auditEvents,
        "update_company_profile"
      );

      return outcome.company;
    })
  );
});
