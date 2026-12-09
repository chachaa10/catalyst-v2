import type { RequestEvent } from "@sveltejs/kit";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { z } from "zod";

export const field = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

type CookieOptions = NonNullable<Parameters<RequestEvent["cookies"]["set"]>[2]>;

const cookieOptions = (attributes: Parameters<typeof toCookieOptions>[0]) => {
  const parsed = toCookieOptions(attributes);
  const options: CookieOptions = {};

  if (parsed.maxAge !== undefined) {
    options.maxAge = parsed.maxAge;
  }

  if (parsed.expires !== undefined) {
    options.expires = parsed.expires;
  }

  if (parsed.domain !== undefined) {
    options.domain = parsed.domain;
  }

  if (parsed.path !== undefined) {
    options.path = parsed.path;
  }

  if (parsed.secure !== undefined) {
    options.secure = parsed.secure;
  }

  if (parsed.httpOnly !== undefined) {
    options.httpOnly = parsed.httpOnly;
  }

  if (parsed.partitioned !== undefined) {
    options.partitioned = parsed.partitioned;
  }

  if (parsed.sameSite !== undefined) {
    options.sameSite = parsed.sameSite;
  }

  return options;
};

export const applyAuthCookies = (event: RequestEvent, response: Response) => {
  const header = response.headers.get("set-cookie");

  if (header === null || header === "") {
    return;
  }

  for (const [name, attributes] of parseSetCookieHeader(header)) {
    event.cookies.set(name, attributes.value, cookieOptions(attributes));
  }
};
