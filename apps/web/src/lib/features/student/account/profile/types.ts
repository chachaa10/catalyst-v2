import type { ProfileChange } from "@catalyst-v2/core/students";

export type ProfileChangeData = ProfileChange;

export interface ProfileSavedData {
  changes?: readonly ProfileChangeData[] | undefined;
  text: string;
  title: string;
}

export interface ProfileActionData {
  error?: string | undefined;
  fieldErrors?: Record<string, string> | undefined;
  intent?: string | undefined;
  saved?: ProfileSavedData | undefined;
}
