export interface ProfileChangeData {
  after: string | null;
  before: string | null;
  label: string;
}

export interface ProfileSavedData {
  changes?: readonly ProfileChangeData[];
  text: string;
  title: string;
}

export interface ProfileActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  saved?: ProfileSavedData;
}
