import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify<string, string, number, ScryptOptions, Buffer>(
  scrypt
);

export const hashSeedPassword = async (password: string) => {
  const salt = randomBytes(16).toString("hex");

  const derived = await scryptAsync(password.normalize("NFKC"), salt, 64, {
    N: 16_384,
    maxmem: 128 * 16_384 * 16 * 2,
    p: 1,
    r: 16,
  });

  return `${salt}:${derived.toString("hex")}`;
};
