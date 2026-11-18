import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

type ScryptWithOptions = (
  password: string,
  salt: string,
  keyLength: number,
  options: ScryptOptions,
  callback: (error: Error | null, derivedKey: Buffer) => void
) => void;

const scryptAsync = promisify(scrypt as ScryptWithOptions);

const KEY_LENGTH = 64;
const N = 16_384;
const P = 1;
const R = 16;
const SALT_BYTES = 16;

/**
 * Hash a temporary password in the Better Auth credential format.
 * The stored value is `salt:key`, both hex. The sign-in check reads it.
 */
export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(SALT_BYTES).toString("hex");
  const derived = await scryptAsync(
    password.normalize("NFKC"),
    salt,
    KEY_LENGTH,
    { N, maxmem: 128 * N * R * 2, p: P, r: R }
  );
  return `${salt}:${derived.toString("hex")}`;
};
