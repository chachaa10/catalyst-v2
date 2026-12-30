export type FailureCode =
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UNAVAILABLE"
  | "DATABASE"
  | "INTERNAL";

export interface ModuleFailure {
  readonly code: FailureCode;
  readonly fieldErrors?: Record<string, string>;
  readonly logCause?: unknown;
  readonly message: string;
}

export const unreachable = (value: never) => value;

export const hasErrorTag = (
  value: unknown,
  tags: readonly string[]
): value is { readonly _tag: string } =>
  typeof value === "object" &&
  value !== null &&
  "_tag" in value &&
  typeof value._tag === "string" &&
  tags.includes(value._tag);

export const validationFailure = (copy: {
  readonly field?: string;
  readonly message: string;
}) => {
  if (copy.field === undefined) {
    const failure: ModuleFailure = {
      code: "VALIDATION",
      message: copy.message,
    };

    return failure;
  }

  const failure: ModuleFailure = {
    code: "VALIDATION",
    fieldErrors: { [copy.field]: copy.message },
    message: copy.message,
  };

  return failure;
};

export const moduleFailure = (code: ModuleFailure["code"], message: string) =>
  ({ code, message }) satisfies ModuleFailure;

export const databaseFailure = (
  message: string,
  logCause: ModuleFailure["logCause"]
) => ({ code: "DATABASE", logCause, message }) satisfies ModuleFailure;

export const validationFieldsFailure = (
  message: string,
  fieldErrors: Record<string, string>
) => ({ code: "VALIDATION", fieldErrors, message }) satisfies ModuleFailure;
