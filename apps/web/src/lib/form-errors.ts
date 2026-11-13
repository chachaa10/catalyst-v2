export interface FieldErrorMessage {
  message: string;
}

/**
 * Convert a superforms field error to the shadcn-svelte Field.Error shape.
 * Superforms stores field errors as a list of strings.
 */
export const fieldErrors = (value: unknown): FieldErrorMessage[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((message) => ({ message }));
};
