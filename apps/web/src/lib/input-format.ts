export const numericDigits = (value: string, maxLength: number) =>
  value.replaceAll(/\D/gu, "").slice(0, maxLength);

export const phoneLocalDigits = (value: string | null | undefined) => {
  const digits = (value ?? "").replaceAll(/\D/gu, "");

  if (digits.startsWith("63")) {
    return digits.slice(2, 12);
  }

  if (digits.startsWith("0")) {
    return digits.slice(1, 11);
  }

  return digits.slice(0, 10);
};

export const toInternationalPhone = (localDigits: string) =>
  `+63${numericDigits(localDigits, 10)}`;

export const phoneFormValue = (localDigits: string) =>
  localDigits === "" ? "" : toInternationalPhone(localDigits);
