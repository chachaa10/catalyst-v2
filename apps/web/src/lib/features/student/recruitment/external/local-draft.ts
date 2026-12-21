import {
  companyModes,
  evidenceTypes,
} from "@catalyst-v2/core/placements-client";

import {
  actionStringOf,
  isActionRecord,
  isActionRecordValue,
  isBoolean,
  isNumber,
  isString,
  parseActionJson,
} from "#lib/action-payload.ts";
import type { ActionRecord, ActionValue } from "#lib/action-payload.ts";
import { settle } from "#lib/settle.ts";

import type { CompanyMode, EvidenceType, LocalDraft } from "./types.ts";

const STORAGE_PREFIX = "catalyst:student-external-draft:v2:";

const storageKey = (ownerKey: string) => `${STORAGE_PREFIX}${ownerKey}`;

const isCompanyMode = (value: ActionValue | undefined): value is CompanyMode =>
  typeof value === "string" &&
  companyModes.some((candidate) => candidate === value);

const isEvidenceType = (
  value: ActionValue | undefined
): value is EvidenceType =>
  typeof value === "string" &&
  evidenceTypes.some((candidate) => candidate === value);

const optionalCompany = (value: ActionValue | undefined) => {
  if (!isActionRecordValue(value)) {
    return null;
  }

  const companyId = actionStringOf(value["companyId"]);
  const registeredName = actionStringOf(value["registeredName"]);

  if (companyId.length === 0 || registeredName.length === 0) {
    return null;
  }

  const { description } = value;
  const { website } = value;

  const company = {
    address: actionStringOf(value["address"]),
    companyId,
    description: isString(description) ? description : null,
    industry: actionStringOf(value["industry"]),
    registeredName,
    website: isString(website) ? website : null,
  } satisfies LocalDraft["selectedCompany"];

  return company;
};

const parseDraft = (value: ActionRecord) => {
  const { requestSlug } = value;
  const { savedAt } = value;
  const { step } = value;

  const draft = {
    allowance: actionStringOf(value["allowance"]),
    companyAddressLine: actionStringOf(value["companyAddressLine"]),
    companyCity: actionStringOf(value["companyCity"]),
    companyDescription: actionStringOf(value["companyDescription"]),
    companyEmail: actionStringOf(value["companyEmail"]),
    companyIndustry: actionStringOf(value["companyIndustry"]),
    companyMode: isCompanyMode(value["companyMode"])
      ? value["companyMode"]
      : "new",
    companyPhone: actionStringOf(value["companyPhone"]),
    companyRegisteredName: actionStringOf(value["companyRegisteredName"]),
    companyWebsite: actionStringOf(value["companyWebsite"]),
    confirmNewCompany: isBoolean(value["confirmNewCompany"])
      ? value["confirmNewCompany"]
      : false,
    evidenceType: isEvidenceType(value["evidenceType"])
      ? value["evidenceType"]
      : "acceptance_letter",
    evidenceVersion: actionStringOf(value["evidenceVersion"]),
    expectedEndDate: actionStringOf(value["expectedEndDate"]),
    expectedStartDate: actionStringOf(value["expectedStartDate"]),
    notes: actionStringOf(value["notes"]),
    positionTitle: actionStringOf(value["positionTitle"]),
    representativeEmail: actionStringOf(value["representativeEmail"]),
    representativeFullName: actionStringOf(value["representativeFullName"]),
    representativePhone: actionStringOf(value["representativePhone"]),
    representativePosition: actionStringOf(value["representativePosition"]),
    requestSlug:
      isString(requestSlug) && requestSlug.length > 0 ? requestSlug : null,
    responsibilities: actionStringOf(value["responsibilities"]),
    savedAt: isNumber(savedAt) ? savedAt : 0,
    schedule: actionStringOf(value["schedule"]),
    selectedCompany: optionalCompany(value["selectedCompany"]),
    step: isNumber(step) ? step : 1,
    supervisorAdditionalContact: actionStringOf(
      value["supervisorAdditionalContact"]
    ),
    supervisorDepartment: actionStringOf(value["supervisorDepartment"]),
    supervisorEmail: actionStringOf(value["supervisorEmail"]),
    supervisorName: actionStringOf(value["supervisorName"]),
    supervisorPhone: actionStringOf(value["supervisorPhone"]),
    supervisorPosition: actionStringOf(value["supervisorPosition"]),
    workLocation: actionStringOf(value["workLocation"]),
  } satisfies LocalDraft;

  return draft;
};

export const loadLocalDraft = async (ownerKey: string) => {
  if (typeof window === "undefined" || ownerKey.length === 0) {
    return null;
  }

  const stored = await settle(
    async () =>
      await Promise.resolve(window.localStorage.getItem(storageKey(ownerKey)))
  );

  if (!stored.ok) {
    return null;
  }

  const raw = stored.value;

  if (raw === null) {
    return null;
  }

  const parsed = parseActionJson(raw);

  return isActionRecord(parsed) ? parseDraft(parsed) : null;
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
