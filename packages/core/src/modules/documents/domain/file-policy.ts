/**
 * The file check from SYS-DD-011.
 * The browser uploads direct to the store. The server records the file, checks
 * the declared type and the size, and waits for the ready state before a
 * download. A file downloads and never shows inline. No malware scan runs in
 * the first release (SYS-DD-004).
 */
export const maxFileBytes = 10 * 1024 * 1024;

/** A signed download link lasts five minutes. */
export const signedLinkSeconds = 300;

export const scanStatuses = [
  "uploaded",
  "checking",
  "ready",
  "rejected",
] as const;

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

/** The declared type that each document kind accepts. */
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
  /** The type the browser sends. */
  declaredType: string;
  sizeBytes: number;
  type: DocumentType;
}

export interface UploadCheck {
  allowed: boolean;
  problems: string[];
}

/** The file type and the size, checked before the record is written. */
export const checkUpload = (facts: UploadFacts): UploadCheck => {
  const problems: string[] = [];
  const types = fileTypesFor[facts.type];
  if (!types.includes(facts.declaredType.toLowerCase())) {
    problems.push(
      types.length === 1 && types[0] === "application/pdf"
        ? "Upload a PDF file."
        : "Upload a PDF, JPG, or PNG file."
    );
  }
  if (!Number.isInteger(facts.sizeBytes) || facts.sizeBytes <= 0) {
    problems.push("The file is empty.");
  }
  if (facts.sizeBytes > maxFileBytes) {
    problems.push("The file is larger than 10 MB.");
  }
  return { allowed: problems.length === 0, problems };
};

const fileHeaders = [
  { bytes: [0x25, 0x50, 0x44, 0x46, 0x2d], type: "application/pdf" },
  { bytes: [0xff, 0xd8, 0xff], type: "image/jpeg" },
  {
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    type: "image/png",
  },
] as const;

/** Check the stored format. This check does not scan for malware. */
export const detectFileType = (body: Uint8Array) =>
  fileHeaders.find(({ bytes }) =>
    bytes.every((value, index) => body[index] === value)
  )?.type ?? null;

/** A download waits for the ready state. */
export const canDownloadFile = (scanStatus: ScanStatus): boolean =>
  scanStatus === "ready";

/** A scan that failed never downloads. */
export const isFileBlocked = (scanStatus: ScanStatus): boolean =>
  scanStatus === "rejected";
