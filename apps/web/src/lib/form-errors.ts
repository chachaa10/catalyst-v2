export interface FieldErrorMessage {
  message: string;
}

/** Convert action field errors from strings to the Field.Error shape. */
export const fieldErrors = (value: unknown): FieldErrorMessage[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((message) => ({ message }));
};
