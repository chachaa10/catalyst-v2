export interface SecuritySavedData {
  text: string;
  title: string;
}

export interface SecurityActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  saved?: SecuritySavedData;
}
