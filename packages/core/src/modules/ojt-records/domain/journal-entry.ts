import { isValidDateOnly } from "./time-calendar";

export const journalBodyMaxLength = 4000;

export const journalProblems = (input: { body: string; entryDate: Date }) => {
  const problems: string[] = [];

  if (input.body.trim().length === 0) {
    problems.push("Write the note.");
  }

  if (input.body.length > journalBodyMaxLength) {
    problems.push(`Keep the note to ${journalBodyMaxLength} characters.`);
  }

  if (Number.isNaN(input.entryDate.getTime())) {
    problems.push("Enter the note date.");
  }

  return problems;
};

export interface JournalFieldProblem {
  field: "body" | "entryDate";
  message: string;
}

export const journalEntryProblems = (input: {
  body: string;
  entryDate: string;
  today: string;
}): JournalFieldProblem[] => {
  const problems: JournalFieldProblem[] = [];

  if (input.body.trim().length === 0) {
    problems.push({ field: "body", message: "Write the journal entry." });
  }

  if (input.body.length > journalBodyMaxLength) {
    problems.push({
      field: "body",
      message: `Keep the journal entry to ${journalBodyMaxLength} characters or fewer.`,
    });
  }

  if (!isValidDateOnly(input.entryDate)) {
    problems.push({
      field: "entryDate",
      message: "Enter a valid entry date.",
    });
  } else if (input.entryDate > input.today) {
    problems.push({
      field: "entryDate",
      message: "Future dates are not allowed. Use today or an earlier date.",
    });
  }

  return problems;
};

export const journalMatchesSearch = (
  entry: { body: string; entryDate: string },
  query: string
) => {
  const needle = query.trim().toLowerCase();

  if (needle.length === 0) {
    return true;
  }

  return (
    entry.body.toLowerCase().includes(needle) ||
    entry.entryDate.toLowerCase().includes(needle)
  );
};

export const journalPreview = (body: string, limit = 120) => {
  const compact = body.replaceAll(/\s+/gu, " ").trim();

  return compact.length <= limit ? compact : `${compact.slice(0, limit - 1)}…`;
};

export type JournalEntryProblemReason =
  | "journal_body_required"
  | "journal_body_too_long"
  | "journal_entry_date_future"
  | "journal_entry_date_invalid";

export interface JournalEntryProblem {
  readonly field: "body" | "entryDate";
  readonly reason: JournalEntryProblemReason;
}

export const journalEntryProblemReasons = (input: {
  body: string;
  entryDate: string;
  today: string;
}): JournalEntryProblem[] => {
  const problems: JournalEntryProblem[] = [];

  if (input.body.trim().length === 0) {
    problems.push({ field: "body", reason: "journal_body_required" });
  }

  if (input.body.length > journalBodyMaxLength) {
    problems.push({ field: "body", reason: "journal_body_too_long" });
  }

  if (!isValidDateOnly(input.entryDate)) {
    problems.push({ field: "entryDate", reason: "journal_entry_date_invalid" });
  } else if (input.entryDate > input.today) {
    problems.push({ field: "entryDate", reason: "journal_entry_date_future" });
  }

  return problems;
};

export type JournalProblemReason =
  | "journal_note_body_required"
  | "journal_note_body_too_long"
  | "journal_note_date_invalid";

export interface JournalProblem {
  readonly field: "body" | "entryDate";
  readonly reason: JournalProblemReason;
}

export const journalProblemReasons = (input: {
  body: string;
  entryDate: Date;
}): JournalProblem[] => {
  const problems: JournalProblem[] = [];

  if (input.body.trim().length === 0) {
    problems.push({ field: "body", reason: "journal_note_body_required" });
  }

  if (input.body.length > journalBodyMaxLength) {
    problems.push({ field: "body", reason: "journal_note_body_too_long" });
  }

  if (Number.isNaN(input.entryDate.getTime())) {
    problems.push({ field: "entryDate", reason: "journal_note_date_invalid" });
  }

  return problems;
};
