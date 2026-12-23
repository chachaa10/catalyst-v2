export interface ProfileChangeData {
  after: string | null;
  before: string | null;
  label: string;
}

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
