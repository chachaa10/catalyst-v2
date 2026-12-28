export interface LedgerFactsView {
  adviserName: string | null;
  companyName: string;
  officialStartDate: string | null;
  positionTitle: string;
  programCode: string;
  programName: string;
  schedule: string | null;
  sectionName: string | null;
  semesterEndDate: string | null;
  studentName: string;
  studentNumber: string | null;
  supervisorName: string | null;
}

export interface LedgerDepartmentPeriodView {
  department: string;
  endedOn: string | null;
  key: string;
  notes: string | null;
  startedOn: string;
}

export interface LedgerView {
  creditEffectMinutes: 0;
  departmentPeriods: LedgerDepartmentPeriodView[];
  facts: LedgerFactsView;
  privateDetails: string | null;
}

export type LedgerPageRead =
  | { kind: "error"; message: string }
  | { kind: "not_found" }
  | { kind: "ready"; value: LedgerView };

export interface LedgerSavedFeedback {
  changes: string[];
  text: string;
  title: string;
}

export interface LedgerActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  saved?: LedgerSavedFeedback;
}
