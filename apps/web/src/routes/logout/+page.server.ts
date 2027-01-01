import { redirect } from "@sveltejs/kit";
import type { Actions, Cookies, ServerLoad } from "@sveltejs/kit";

import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

type SameSite = NonNullable<Parameters<Cookies["delete"]>[1]>["sameSite"];

const clearCookieHeader = (cookies: Cookies, header: string) => {
  const [pair = "", ...attributes] = header.split(";");
  const separator = pair.indexOf("=");
  const name = separator === -1 ? "" : pair.slice(0, separator).trim();

  if (!name) {
    return;
  }

  let path = "/";
  let sameSite: SameSite = "lax";
  let secure = false;

  for (const rawAttribute of attributes) {
    const attribute = rawAttribute.trim();
    const lowered = attribute.toLowerCase();

    if (lowered.startsWith("path=")) {
      path = attribute.slice("path=".length) || "/";
    } else if (lowered === "samesite=strict") {
      sameSite = "strict";
    } else if (lowered === "samesite=none") {
      sameSite = "none";
    } else if (lowered === "secure") {
      secure = true;
    }
  }

  cookies.delete(name, {
    path,
    sameSite,
    secure,
  });
};

export const load: ServerLoad = () => {
  redirect(303, "/login");
};

export const actions = {
  default: async ({ cookies, request }) => {
    const signedOut = await settle(
      async () =>
        await auth.api.signOut({
          asResponse: true,
          headers: request.headers,
        })
    );

    if (signedOut.ok) {
      for (const header of signedOut.value.headers.getSetCookie()) {
        clearCookieHeader(cookies, header);
      }
    }

    return redirect(303, "/login");
  },
} satisfies Actions;
