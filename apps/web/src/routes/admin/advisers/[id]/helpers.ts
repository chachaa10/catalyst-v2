export const messageFor = (form: unknown): string => {
  if (form && typeof form === "object" && "message" in form) {
    return String((form as { message: unknown }).message ?? "");
  }
  return "";
};
