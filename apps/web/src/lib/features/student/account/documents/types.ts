export interface DocumentChangeData {
  after: string | null;
  before: string | null;
  label: string;
}

export interface DocumentSavedData {
  changes?: DocumentChangeData[];
  text: string;
  title: string;
}

export interface DocumentActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  saved?: DocumentSavedData;
}
