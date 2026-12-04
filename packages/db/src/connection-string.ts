const legacySslModes = new Set(["prefer", "require", "verify-ca"]);

export const normalizeSslMode = (connectionString: string) => {
  if (!URL.canParse(connectionString)) {
    return connectionString;
  }

  const url = new URL(connectionString);

  if (
    !legacySslModes.has(url.searchParams.get("sslmode") ?? "") ||
    url.searchParams.get("uselibpqcompat") === "true"
  ) {
    return connectionString;
  }

  url.searchParams.set("sslmode", "verify-full");

  return url.toString();
};
