export interface ParsedFullName {
  extensionName?: string | undefined;
  givenName: string;
  middleName?: string | undefined;
  surname: string;
}

export const parseFullName = (name: string): ParsedFullName | undefined => {
  const parts = name.trim().split(/\s+/u).filter(Boolean);

  if (parts.length === 0) {
    return undefined;
  }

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

  return {
    ...(extensionName && { extensionName }),
    givenName,
    ...(middleName && { middleName }),
    surname,
  };
};

export const deriveDisplayName = (name: ParsedFullName): string => {
  const normalize = (value: string) =>
    value.trim().split(/\s+/u).filter(Boolean).join(" ");
  const givenName = normalize(name.givenName);
  const surname = normalize(name.surname);
  const middleName = name.middleName ? normalize(name.middleName) : "";
  const extensionName = name.extensionName
    ? normalize(name.extensionName)
    : "";
  const middleInitial = middleName
    ? `${(middleName.charAt(0) ?? "").toUpperCase()}.`
    : undefined;

  return [givenName, middleInitial, surname, extensionName]
    .filter(Boolean)
    .join(" ");
};
