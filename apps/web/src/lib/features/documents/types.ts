import type { ProfileChange } from "@catalyst-v2/core/students";

export type DocumentChangeData = ProfileChange;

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
