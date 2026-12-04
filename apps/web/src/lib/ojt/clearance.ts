import { Schema } from "effect";

import type { ClearanceDocKind } from "./views.js";

export type FolderRoute = "outside" | "portal";

export interface ClearanceDocumentRule {
  field: "companyAcceptance" | "memorandum" | "statementOfCoResponsibility";
  kind: ClearanceDocKind;
  label: string;
  missing: string;
  rule: string;
  templateKind: string;
}

export const clearanceDocumentRules: ClearanceDocumentRule[] = [
  {
    field: "companyAcceptance",
    kind: "company_acceptance",
    label: "Company acceptance form",
    missing: "Choose the signed company acceptance form.",
    rule: "The company representative signs the form. The student fills the name and keeps the paper copy. The date on this form is not clearance to start.",
    templateKind: "company_acceptance",
  },
  {
    field: "memorandum",
    kind: "memorandum_of_agreement",
    label: "Memorandum of Agreement (MOA)",
    missing: "Choose the sealed MOA.",
    rule: "The company and the school sign the school draft. A notary seals it outside Catalyst. Do not change the terms or the hours in the draft.",
    templateKind: "memorandum_of_agreement",
  },
  {
    field: "statementOfCoResponsibility",
    kind: "statement_of_co_responsibility",
    label: "Statement of Co-Responsibility (SCR)",
    missing: "Choose the sealed SCR.",
    rule: "The student and the parent or guardian sign on paper. The attorney seal applies. The form does not allow an electronic signature.",
    templateKind: "statement_of_co_responsibility",
  },
];

export const maxFolderFileBytes = 10 * 1024 * 1024;

export const folderSlotMarkers = [
  { field: "companyAcceptance", marker: "savedCompanyAcceptance" },
  { field: "memorandum", marker: "savedMemorandum" },
  {
    field: "statementOfCoResponsibility",
    marker: "savedStatementOfCoResponsibility",
  },
] as const satisfies readonly { field: FolderSlotKey; marker: string }[];

export const folderSlotKinds: Record<FolderSlotKey, ClearanceDocKind> = {
  companyAcceptance: "company_acceptance",
  memorandum: "memorandum_of_agreement",
  statementOfCoResponsibility: "statement_of_co_responsibility",
};

export interface FolderValues {
  outsideCompanyAddress: string;
  outsideCompanyName: string;
  route: FolderRoute | "";
}

export type FolderSlotKey =
  | "companyAcceptance"
  | "memorandum"
  | "statementOfCoResponsibility";

export type FolderFiles = Record<FolderSlotKey, File | null>;

export type FolderFieldErrors = Record<string, string>;

export interface FolderCheck {
  fieldErrors: FolderFieldErrors;

  files: FolderFiles;
  ok: boolean;
  values: FolderValues;
}

export interface FolderInput {
  companyAcceptance: FormDataEntryValue | null;
  memorandum: FormDataEntryValue | null;
  outsideCompanyAddress: FormDataEntryValue | null;
  outsideCompanyName: FormDataEntryValue | null;
  route: FormDataEntryValue | null;
  statementOfCoResponsibility: FormDataEntryValue | null;
}

const isText = (value: FormDataEntryValue | null): value is string =>
  Schema.is(Schema.String)(value);

const textOf = (value: FormDataEntryValue | null) =>
  isText(value) ? value.trim() : "";

const fileOf = (value: FormDataEntryValue | null) =>
  value instanceof File ? value : null;

const fileProblem = (file: File | null, missing: string) => {
  if (file === null || file.size === 0) {
    return missing;
  }

  if (file.size > maxFolderFileBytes) {
    return "The file is larger than 10 MB.";
  }

  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  return isPdf ? null : "Choose a PDF file.";
};

const routeOf = (value: FormDataEntryValue | null) =>
  value === "outside" || value === "portal" ? value : "";

export const folderFileProblem = (
  value: FormDataEntryValue | null,
  field: FolderSlotKey
) => {
  const rule = clearanceDocumentRules.find((row) => row.field === field);

  if (!rule) {
    return "Choose a known folder item.";
  }

  return fileProblem(fileOf(value), rule.missing);
};

export const checkFolderInput = (
  input: FolderInput,
  options: { hasAcceptedOffer: boolean; kept?: readonly FolderSlotKey[] }
) => {
  const fieldErrors: FolderFieldErrors = {};
  const route = routeOf(input.route);
  const outsideCompanyName = textOf(input.outsideCompanyName);
  const outsideCompanyAddress = textOf(input.outsideCompanyAddress);

  if (route === "") {
    fieldErrors.route = "Choose the Catalyst offer or the outside company.";
  } else if (route === "portal" && !options.hasAcceptedOffer) {
    fieldErrors.route =
      "Accept a Catalyst offer before you send this folder, or choose an outside company.";
  } else if (route === "outside") {
    if (outsideCompanyName.length === 0) {
      fieldErrors.outsideCompanyName = "Enter the outside company name.";
    }

    if (outsideCompanyAddress.length === 0) {
      fieldErrors.outsideCompanyAddress = "Enter the outside company address.";
    }
  }

  const files: FolderFiles = {
    companyAcceptance: fileOf(input.companyAcceptance),
    memorandum: fileOf(input.memorandum),
    statementOfCoResponsibility: fileOf(input.statementOfCoResponsibility),
  };

  const kept = new Set(options.kept);

  for (const rule of clearanceDocumentRules) {
    if (kept.has(rule.field) && files[rule.field] === null) {
      continue;
    }

    const problem = fileProblem(files[rule.field], rule.missing);

    if (problem !== null) {
      fieldErrors[rule.field] = problem;
    }
  }

  return {
    fieldErrors,
    files,
    ok: Object.keys(fieldErrors).length === 0,
    values: {
      outsideCompanyAddress,
      outsideCompanyName,
      route,
    },
  } satisfies FolderCheck;
};
