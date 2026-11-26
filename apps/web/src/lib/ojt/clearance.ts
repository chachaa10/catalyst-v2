/**
 * The initial folder checklist. Both routes send the same three paper items
 * to the OJT Adviser. The screen shows the rule and the school template beside
 * each field, and it checks every field before one final send.
 */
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

export interface FolderValues {
  outsideCompanyAddress: string;
  outsideCompanyName: string;
  route: FolderRoute | "";
}

export interface FolderFiles {
  companyAcceptance: File;
  memorandum: File;
  statementOfCoResponsibility: File;
}

export type FolderFieldErrors = Record<string, string>;

export interface FolderCheck {
  fieldErrors: FolderFieldErrors;
  files: FolderFiles | null;
  ok: boolean;
  values: FolderValues;
}

export interface FolderInput {
  companyAcceptance: unknown;
  memorandum: unknown;
  outsideCompanyAddress: unknown;
  outsideCompanyName: unknown;
  route: unknown;
  statementOfCoResponsibility: unknown;
}

const textOf = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const fileOf = (value: unknown): File | null =>
  value instanceof File ? value : null;

const fileProblem = (file: File | null, missing: string): string | null => {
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

const routeOf = (value: unknown): FolderRoute | "" =>
  value === "outside" || value === "portal" ? value : "";

/**
 * Check the route, the outside host fields, and the three files in one pass.
 * The caller gets every error at once, and the entered values to put back.
 */
export const checkFolderInput = (
  input: FolderInput,
  options: { hasAcceptedOffer: boolean }
): FolderCheck => {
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

  const fileValues = {
    companyAcceptance: fileOf(input.companyAcceptance),
    memorandum: fileOf(input.memorandum),
    statementOfCoResponsibility: fileOf(input.statementOfCoResponsibility),
  };

  for (const rule of clearanceDocumentRules) {
    const problem = fileProblem(fileValues[rule.field], rule.missing);
    if (problem) {
      fieldErrors[rule.field] = problem;
    }
  }

  const files =
    fileValues.companyAcceptance &&
    fileValues.memorandum &&
    fileValues.statementOfCoResponsibility
      ? {
          companyAcceptance: fileValues.companyAcceptance,
          memorandum: fileValues.memorandum,
          statementOfCoResponsibility: fileValues.statementOfCoResponsibility,
        }
      : null;

  return {
    fieldErrors,
    files,
    ok: Object.keys(fieldErrors).length === 0 && files !== null,
    values: {
      outsideCompanyAddress,
      outsideCompanyName,
      route,
    },
  };
};
