export interface JournalEntryData {
  body: string;
  createdAt: string;
  entryDate: string;
  id: string;
  updatedAt: string;
}

export interface JournalPlacementData {
  adviserName: string | null;
  companyName: string;
  id: string;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  schedule: string | null;
  slug: string;
  status: string;
}

export interface JournalSaveData {
  changes: string[];
  characters: number;
  entryDate: string;
  entryId: string;
  mode: "created" | "unchanged" | "updated";
  text: string;
  title: string;
}

export interface JournalActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  saved?: JournalSaveData;
}
