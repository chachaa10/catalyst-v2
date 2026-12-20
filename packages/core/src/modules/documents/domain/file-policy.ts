export const maxFileBytes = 10 * 1024 * 1024;

export const signedLinkSeconds = 300;

export const scanStatuses = ["pending", "clean", "infected"] as const;

export type ScanStatus = (typeof scanStatuses)[number];

export const documentTypes = [
  "resume",
  "cover_letter",
  "business_license",
  "registration",
  "moa",
  "weekly_report",
  "completion_form",
  "endorsement_letter",
  "company_acceptance",
  "statement_of_co_responsibility",
  "ojt_template",
  "narrative_report",
  "representative_authority",
  "other",
] as const;

export type DocumentType = (typeof documentTypes)[number];

const pdf = ["application/pdf"] as const;
const scan = ["application/pdf", "image/jpeg", "image/png"] as const;

export const fileTypesFor: Record<DocumentType, readonly string[]> = {
  business_license: scan,
  company_acceptance: scan,
  completion_form: scan,
  cover_letter: pdf,
  endorsement_letter: scan,
  moa: scan,
  narrative_report: pdf,
  ojt_template: scan,
  other: scan,
  registration: scan,
  representative_authority: scan,
  resume: pdf,
  statement_of_co_responsibility: scan,
  weekly_report: pdf,
};

export interface UploadFacts {
  declaredType: string;
  sizeBytes: number;
  type: DocumentType;
}

export const uploadProblemCodes = [
  "file_type_pdf",
  "file_type_scan",
  "file_empty",
  "file_too_large",
] as const;

export type UploadProblemCode = (typeof uploadProblemCodes)[number];

export interface UploadCheck {
  allowed: boolean;
  codes: UploadProblemCode[];
  problems: string[];
}

const uploadProblemCopy: Record<UploadProblemCode, string> = {
  file_empty: "The file is empty.",
  file_too_large: "The file is larger than 10 MB.",
  file_type_pdf: "Upload a PDF file.",
  file_type_scan: "Upload a PDF, JPG, or PNG file.",
};

export const checkUpload = (facts: UploadFacts) => {
  const codes: UploadProblemCode[] = [];
  const types = fileTypesFor[facts.type];

  if (!types.includes(facts.declaredType.toLowerCase())) {
    codes.push(
      types.length === 1 && types[0] === "application/pdf"
        ? "file_type_pdf"
        : "file_type_scan"
    );
  }

  if (!Number.isInteger(facts.sizeBytes) || facts.sizeBytes <= 0) {
    codes.push("file_empty");
  }

  if (facts.sizeBytes > maxFileBytes) {
    codes.push("file_too_large");
  }

  return {
    allowed: codes.length === 0,
    codes,
    problems: codes.map((code) => uploadProblemCopy[code]),
  };
};

const fileHeaders = [
  { bytes: [0x25, 0x50, 0x44, 0x46, 0x2d], type: "application/pdf" },
  { bytes: [0xff, 0xd8, 0xff], type: "image/jpeg" },
  {
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    type: "image/png",
  },
] as const;

export const detectFileType = (body: Uint8Array) =>
  fileHeaders.find(({ bytes }) =>
    bytes.every((value, index) => body[index] === value)
  )?.type ?? null;

export const canDownloadFile = (scanStatus: ScanStatus) =>
  scanStatus !== "infected";

export const isFileBlocked = (scanStatus: ScanStatus) =>
  scanStatus === "infected";
