export interface DataRequestSavedData {
  reference: string;
  text: string;
  title: string;
}

export interface DataRequestActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  saved?: DataRequestSavedData;
}
