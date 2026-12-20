import { companyModes, evidenceTypes } from "@catalyst-v2/core/placements";
import { Effect, Option, Schema } from "effect";

import { settle } from "#lib/settle.ts";

import type { CompanyMode, EvidenceType, LocalDraft } from "./types.ts";

const STORAGE_PREFIX = "catalyst:student-external-draft:v2:";

const storageKey = (ownerKey: string) => `${STORAGE_PREFIX}${ownerKey}`;

const defaultCompanyMode: CompanyMode = "new";
const defaultEvidenceType: EvidenceType = "acceptance_letter";

const stringField = Schema.String.pipe(
  Schema.withDecodingDefault(Effect.succeed("")),
  Schema.catchDecoding(() => Effect.succeedSome(""))
);

const nullableStringField = Schema.NullOr(Schema.String).pipe(
  Schema.withDecodingDefault(Effect.succeed(null)),
  Schema.catchDecoding(() => Effect.succeedSome(null))
);

const requestSlugField = Schema.NullOr(
  Schema.String.pipe(Schema.check(Schema.isMinLength(1)))
).pipe(
  Schema.withDecodingDefault(Effect.succeed(null)),
  Schema.catchDecoding(() => Effect.succeedSome(null))
);

const nonEmptyStringField = Schema.String.pipe(
  Schema.check(Schema.isMinLength(1))
);

const companyModeField = Schema.Literals(companyModes).pipe(
  Schema.withDecodingDefault(Effect.succeed(defaultCompanyMode)),
  Schema.catchDecoding(() => Effect.succeedSome(defaultCompanyMode))
);

const evidenceTypeField = Schema.Literals(evidenceTypes).pipe(
  Schema.withDecodingDefault(Effect.succeed(defaultEvidenceType)),
  Schema.catchDecoding(() => Effect.succeedSome(defaultEvidenceType))
);

const booleanField = Schema.Boolean.pipe(
  Schema.withDecodingDefault(Effect.succeed(false)),
  Schema.catchDecoding(() => Effect.succeedSome(false))
);

const numberField = (fallback: number) =>
  Schema.Finite.pipe(
    Schema.withDecodingDefault(Effect.succeed(fallback)),
    Schema.catchDecoding(() => Effect.succeedSome(fallback))
  );

const selectedCompanyField = Schema.NullOr(
  Schema.Struct({
    address: stringField,
    companyId: nonEmptyStringField,
    description: nullableStringField,
    industry: stringField,
    registeredName: nonEmptyStringField,
    website: nullableStringField,
  })
).pipe(
  Schema.withDecodingDefault(Effect.succeed(null)),
  Schema.catchDecoding(() => Effect.succeedSome(null))
);

const localDraftSchema = Schema.Struct({
  allowance: stringField,
  companyAddressLine: stringField,
  companyCity: stringField,
  companyDescription: stringField,
  companyEmail: stringField,
  companyIndustry: stringField,
  companyMode: companyModeField,
  companyPhone: stringField,
  companyRegisteredName: stringField,
  companyWebsite: stringField,
  confirmNewCompany: booleanField,
  evidenceType: evidenceTypeField,
  evidenceVersion: stringField,
  expectedEndDate: stringField,
  expectedStartDate: stringField,
  notes: stringField,
  positionTitle: stringField,
  representativeEmail: stringField,
  representativeFullName: stringField,
  representativePhone: stringField,
  representativePosition: stringField,
  requestSlug: requestSlugField,
  responsibilities: stringField,
  savedAt: numberField(0),
  schedule: stringField,
  selectedCompany: selectedCompanyField,
  step: numberField(1),
  supervisorAdditionalContact: stringField,
  supervisorDepartment: stringField,
  supervisorEmail: stringField,
  supervisorName: stringField,
  supervisorPhone: stringField,
  supervisorPosition: stringField,
  workLocation: stringField,
});

const decodeLocalDraft = Schema.decodeUnknownOption(
  Schema.fromJsonString(localDraftSchema)
);

export const loadLocalDraft = async (ownerKey: string) => {
  if (typeof window === "undefined" || ownerKey.length === 0) {
    return null;
  }

  const stored = await settle(
    async () =>
      await Promise.resolve(window.localStorage.getItem(storageKey(ownerKey)))
  );

  if (!stored.ok || stored.value === null) {
    return null;
  }

  return Option.getOrNull(decodeLocalDraft(stored.value));
};

export const saveLocalDraft = (ownerKey: string, draft: LocalDraft) => {
  if (typeof window === "undefined" || ownerKey.length === 0) {
    return;
  }

  window.localStorage.setItem(storageKey(ownerKey), JSON.stringify(draft));
};

export const clearLocalDraft = (ownerKey: string) => {
  if (typeof window === "undefined" || ownerKey.length === 0) {
    return;
  }

  window.localStorage.removeItem(storageKey(ownerKey));
};
