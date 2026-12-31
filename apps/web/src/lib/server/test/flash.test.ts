import type { Cookies } from "@sveltejs/kit";
import { describe, expect, it } from "vite-plus/test";

import {
  setAdviserFlash,
  setAuditorFlash,
  takeAdviserFlash,
  takeAuditorFlash,
  takeFlash,
} from "@/lib/server/flash.server";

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

  it("reads and clears the adviser flash at the adviser path", () => {
    const raw = encodeURIComponent(
      JSON.stringify({ text: "Saved.", tone: "success" })
    );

    expect(takeAdviserFlash(cookiesWith(raw).cookies)).toStrictEqual({
      text: "Saved.",
      tone: "success",
    });
  });

  it("reads and clears the auditor flash at the auditor path", () => {
    const raw = encodeURIComponent(
      JSON.stringify({ text: "Decided.", tone: "success" })
    );

    expect(takeAuditorFlash(cookiesWith(raw).cookies)).toStrictEqual({
      text: "Decided.",
      tone: "success",
    });
  });
});

const recorder = () => {
  const set: { name: string; options?: unknown; value: string }[] = [];

  const cookies: Cookies = {
    delete: () => {},
    get: () => {},
    getAll: () => [],
    parse: () => ({ name: "", value: undefined }),
    serialize: (name, value) => `${name}=${value}`,
    set: (name, value, options) => {
      set.push({ name, options, value });
    },
  };

  return { cookies, set };
};

describe("role flash writers", () => {
  it("writes adviser flash with the adviser cookie path", () => {
    const jar = recorder();

    setAdviserFlash(jar.cookies, "Saved.", { title: "Profile updated" });

    expect(jar.set).toHaveLength(1);
    expect(jar.set[0]?.name).toBe("adviser_flash");
    expect(jar.set[0]?.options).toMatchObject({ path: "/adviser" });
  });

  it("writes auditor flash with the auditor cookie path", () => {
    const jar = recorder();

    setAuditorFlash(jar.cookies, "Decided.", { title: "Evidence approved" });

    expect(jar.set).toHaveLength(1);
    expect(jar.set[0]?.name).toBe("auditor_flash");
    expect(jar.set[0]?.options).toMatchObject({ path: "/auditor" });
  });
});
