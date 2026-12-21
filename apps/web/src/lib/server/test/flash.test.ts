import type { Cookies } from "@sveltejs/kit";
import { describe, expect, it } from "vite-plus/test";

import { takeFlash } from "@/lib/server/flash.server";

interface DeletedCookie {
  readonly name: string;
  readonly path?: string;
}

const cookiesWith = (value: string) => {
  const deleted: DeletedCookie[] = [];

  const cookies: Cookies = {
    delete: (name, options) => {
      deleted.push(
        options?.path === undefined ? { name } : { name, path: options.path }
      );
    },
    get: () => value,
    getAll: () => [],
    parse: () => ({ name: "", value: undefined }),
    serialize: (name, cookieValue) => `${name}=${cookieValue}`,
    set: () => {},
  };

  return { cookies, deleted };
};

const createdTerm = {
  changes: [
    "Semester: First",
    "Start date: Aug 17, 2031",
    "End date: Dec 18, 2031",
    "State: Planned",
  ],
  link: { href: "/admin/terms/2031-2032-1st", label: "View term" },
  text: "Term 2031-2032 A.Y. First Semester (2031-2032-1st) created.",
  title: "Term created",
  tone: "success",
  v: 1,
};

describe(takeFlash, () => {
  it("returns feedback from a percent-encoded cookie without throwing", () => {
    const raw = encodeURIComponent(JSON.stringify(createdTerm));
    const jar = cookiesWith(raw);

    expect(takeFlash(jar.cookies)).toStrictEqual({
      changes: createdTerm.changes,
      link: createdTerm.link,
      text: createdTerm.text,
      title: createdTerm.title,
      tone: "success",
    });
    expect(jar.deleted).toStrictEqual([
      { name: "admin_flash", path: "/admin" },
    ]);
  });

  it("keeps a legacy plain-text cookie as feedback text", () => {
    expect(
      takeFlash(cookiesWith("Legacy flash message").cookies)
    ).toStrictEqual({
      text: "Legacy flash message",
      tone: "success",
    });
  });

  it("falls back to the raw cookie when percent decoding fails", () => {
    const raw = "%E0%A4%A";

    expect(takeFlash(cookiesWith(raw).cookies)).toStrictEqual({
      text: raw,
      tone: "success",
    });
  });
});
