import type { Cookies } from "@sveltejs/kit";

const FLASH_COOKIE = "admin_flash";
const FLASH_MAX_AGE = 30;
const FLASH_PATH = "/admin";

/**
 * The cookie holds the exact feedback text, so the next screen announces the
 * same words the register holds.
 */
export const setFlash = (cookies: Cookies, text: string) => {
  cookies.set(FLASH_COOKIE, text, {
    httpOnly: true,
    maxAge: FLASH_MAX_AGE,
    path: FLASH_PATH,
    sameSite: "lax",
  });
};

export const takeFlash = (cookies: Cookies) => {
  const text = cookies.get(FLASH_COOKIE) ?? null;
  if (text !== null) {
    cookies.delete(FLASH_COOKIE, { path: FLASH_PATH });
  }
  return text;
};
