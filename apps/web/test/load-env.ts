import { existsSync, readFileSync } from "node:fs";

export const loadEnvFile = (file: string) => {
  if (!existsSync(file)) {
    return;
  }

  for (const line of readFileSync(file, "utf-8").split("\n")) {
    const match = /^(?<key>[A-Z_]+)=(?<value>.*)$/u.exec(line.trim());
    const key = match?.groups?.["key"];
    const value = match?.groups?.["value"];

    if (
      key === undefined ||
      key === "" ||
      value === undefined ||
      process.env[key] !== undefined
    ) {
      continue;
    }

    process.env[key] = value.replaceAll(/^["']|["']$/gu, "");
  }
};
