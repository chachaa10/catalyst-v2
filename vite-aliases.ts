import { fileURLToPath } from "node:url";

export const aliases = {
  "@": fileURLToPath(new URL("apps/web/src", import.meta.url)),
  "@auth": fileURLToPath(new URL("packages/auth/src", import.meta.url)),
  "@core": fileURLToPath(new URL("packages/core/src", import.meta.url)),
  "@db": fileURLToPath(new URL("packages/db/src", import.meta.url)),
} satisfies Record<string, string>;
