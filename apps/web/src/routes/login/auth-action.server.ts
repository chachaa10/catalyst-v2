import type { RequestEvent } from "@sveltejs/kit";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { z } from "zod";

export const field = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

export const applyAuthCookies = (event: RequestEvent, response: Response) => {
  const header = response.headers.get("set-cookie");

  if (header === null || header === "") {
    return;
  }

  for (const [name, attributes] of parseSetCookieHeader(header)) {
    event.cookies.set(name, attributes.value, toCookieOptions(attributes));
  }
};
