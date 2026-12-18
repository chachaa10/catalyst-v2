export interface ParsedFullName {
  extensionName?: string | undefined;
  givenName: string;
  middleName?: string | undefined;
  surname: string;
}

const normalizeNamePart = (value: string) =>
  value.trim().split(/\s+/u).filter(Boolean).join(" ");

export const parseFullName = (name: string) => {
  const parts = name.trim().split(/\s+/u).filter(Boolean);

  const extensions: string[] = [];

  while (
    parts.length > 1 &&
    /^(?:iii|iv|jr|sr|ii)\.?$/iu.test(parts.at(-1) ?? "")
  ) {
    extensions.unshift(parts.pop() ?? "");
  }

  const givenName =
    parts.length >= 3 ? parts.slice(0, -2).join(" ") : (parts[0] ?? "");

  const surname = parts.at(-1) ?? givenName;
  const middleName = parts.length >= 3 ? parts.at(-2) : undefined;
  const extensionName = extensions.join(" ") || undefined;

  return parts.length === 0
    ? undefined
    : ({
        ...(extensionName !== undefined && { extensionName }),
        givenName,
        ...(middleName !== undefined && { middleName }),
        surname,
      } satisfies ParsedFullName);
};

export const deriveDisplayName = (name: ParsedFullName) => {
  const givenName = normalizeNamePart(name.givenName);
  const surname = normalizeNamePart(name.surname);

  const middleName =
    name.middleName === undefined ? "" : normalizeNamePart(name.middleName);

  const extensionName =
    name.extensionName === undefined
      ? ""
      : normalizeNamePart(name.extensionName);

  const middleInitial = middleName
    ? `${(middleName.charAt(0) ?? "").toUpperCase()}.`
    : undefined;

  return [givenName, middleInitial, surname, extensionName]
    .filter(Boolean)
    .join(" ");
};
