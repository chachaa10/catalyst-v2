import type { Cookies } from "@sveltejs/kit";

const FLASH_COOKIE = "admin_flash";
const FLASH_MAX_AGE = 30;
const FLASH_PATH = "/admin";

export const setFlash = (cookies: Cookies) => {
  cookies.set(FLASH_COOKIE, "1", {
    httpOnly: true,
    maxAge: FLASH_MAX_AGE,
    path: FLASH_PATH,
    sameSite: "lax",
  });
};

export const takeFlash = (cookies: Cookies) => {
  const active = cookies.get(FLASH_COOKIE) === "1";
  if (active) {
    cookies.delete(FLASH_COOKIE, { path: FLASH_PATH });
  }
  return active;
};
