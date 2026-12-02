import type { RequestEvent } from "@sveltejs/kit";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";

/**
 * Read one form field. Authentication fields are strings. The checkbox is
 * mapped to a string before zod sees it.
 */
export const field = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Forward the cookies Better Auth set on its response to the action. */
export const applyAuthCookies = (
  event: RequestEvent,
  response: Response
): void => {
  const header = response.headers.get("set-cookie");
  if (!header) {
    return;
  }
  for (const [name, attributes] of parseSetCookieHeader(header)) {
    event.cookies.set(name, attributes.value, toCookieOptions(attributes));
  }
};
