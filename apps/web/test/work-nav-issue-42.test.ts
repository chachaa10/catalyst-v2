/**
 * The role navigation. Ticket #42.
 *
 * Each role reads at most five work destinations, and those labels come from
 * the parent spec #29. An old link still opens its page and still marks the
 * section that holds it. Account and privacy utilities stay outside the work
 * destinations.
 */
import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  accountUtilities,
  roleLabels,
  sectionOfPath,
  workSections,
} from "../src/lib/navigation/work-nav";
import type { RoleKey } from "../src/lib/navigation/work-nav";

/** The labels the parent spec names for each role. */
const specLabels: Record<RoleKey, string[]> = {
  admin: ["Home", "School setup", "People", "Companies", "Records"],
  adviser: ["Home", "Reviews", "Students", "School forms", "Hours targets"],
  auditor: ["Home", "Reviews"],
  employer: ["Home", "Company", "Openings", "Applications", "Hosted students"],
  student: ["Home", "Internships", "My internship", "School forms"],
};

/** The links the old navigation offered. Each one must still open a page. */
const oldLinks: Record<RoleKey, string[]> = {
  admin: [
    "/admin",
    "/admin/terms",
    "/admin/sections",
    "/admin/section-courses",
    "/admin/holidays",
    "/admin/courses",
    "/admin/students",
    "/admin/staff",
    "/admin/permissions",
    "/admin/companies",
    "/admin/memberships",
    "/admin/verification",
    "/admin/placements",
    "/admin/audit",
    "/admin/reports",
    "/admin/archive",
    "/admin/data-requests",
  ],
  adviser: [
    "/adviser",
    "/adviser/placements",
    "/adviser/war",
    "/adviser/sections",
    "/adviser/templates",
    "/adviser/announcements",
    "/adviser/programs",
  ],
  auditor: ["/auditor", "/auditor/queue"],
  employer: [
    "/employer",
    "/employer/company",
    "/employer/postings",
    "/employer/applications",
    "/employer/placements",
  ],
  student: [
    "/student",
    "/student/postings",
    "/student/applications",
    "/student/placement",
    "/student/journal",
    "/student/war",
    "/student/records",
    "/student/templates",
    "/student/data-requests",
  ],
};

const roles = Object.keys(specLabels) as RoleKey[];

/** One page path per file under the routes folder, with a sample record id. */
const routePaths = (): string[] => {
  const root = path.resolve(import.meta.dirname, "../src/routes");
  const found: string[] = [];
  const walk = (folder: string, segments: string[]): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const next = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (
          entry.name === "api" ||
          entry.name === "rpc" ||
          entry.name === "ai"
        ) {
          continue;
        }
        const taken = entry.name.startsWith("(")
          ? segments
          : [...segments, entry.name];
        walk(next, taken);
        continue;
      }
      if (entry.name === "+page.svelte") {
        found.push(`/${segments.join("/")}`);
      }
    }
  };
  walk(root, []);
  return found.map((route) =>
    route
      .split("/")
      .map((segment) => (segment.startsWith("[") ? "sample-record" : segment))
      .join("/")
  );
};

const pages = routePaths();

const holdsRoute = (href: string): boolean =>
  pages.some((page) => page === href || page.startsWith(`${href}/`));

describe("the role navigation for issue 42", () => {
  it.each(roles)("%s reads at most five work destinations", (role) => {
    expect(workSections[role].length).toBeLessThanOrEqual(5);
    expect(workSections[role].length).toBeGreaterThan(0);
  });

  it.each(roles)("%s names the destinations from the parent spec", (role) => {
    expect(workSections[role].map((section) => section.label)).toEqual(
      specLabels[role]
    );
  });

  it.each(roles)("%s opens one section page from each destination", (role) => {
    for (const section of workSections[role]) {
      expect(
        section.pages.map((page) => page.href),
        `${section.label} holds its destination`
      ).toContain(section.href);
    }
  });

  it.each(roles)("%s holds no duplicate destination label", (role) => {
    const labels = workSections[role].map((section) => section.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it.each(roles)("%s offers only pages that exist", (role) => {
    for (const section of workSections[role]) {
      for (const page of section.pages) {
        expect(holdsRoute(page.href), `${page.href} has a page`).toBe(true);
      }
      expect(holdsRoute(section.href), `${section.href} has a page`).toBe(true);
    }
  });

  it.each(roles)("%s keeps every old link inside a section", (role) => {
    for (const href of oldLinks[role]) {
      const section = sectionOfPath(role, href);
      const utility = accountUtilities(role).some((item) => item.href === href);
      expect(section !== null || utility, `${href} still has a place`).toBe(
        true
      );
      expect(holdsRoute(href), `${href} still opens a page`).toBe(true);
    }
  });

  it.each(roles)("%s marks the section of a deep page", (role) => {
    for (const section of workSections[role]) {
      for (const page of section.pages) {
        expect(
          sectionOfPath(role, page.href)?.label,
          `${page.href} sits in ${section.label}`
        ).toBe(section.label);
        expect(
          sectionOfPath(role, `${page.href}/sample-record`)?.label,
          `a record of ${page.href} sits in ${section.label}`
        ).toBe(section.label);
      }
    }
  });

  it("keeps the account and privacy utilities out of the work destinations", () => {
    for (const role of roles) {
      const hrefs = workSections[role].flatMap((section) =>
        section.pages.map((page) => page.href)
      );
      for (const href of hrefs) {
        expect(href.startsWith("/privacy"), `${href} is a utility`).toBe(false);
        expect(
          href.startsWith("/terms-and-conditions"),
          `${href} is a utility`
        ).toBe(false);
        expect(href.includes("/settings"), `${href} is a utility`).toBe(false);
      }
    }
  });

  it("offers privacy and terms to every role", () => {
    for (const role of roles) {
      const hrefs = accountUtilities(role).map((item) => item.href);
      expect(hrefs).toContain("/privacy");
      expect(hrefs).toContain("/terms-and-conditions");
    }
  });

  it.each(["admin", "student"] as const)(
    "%s keeps its own Data requests screen easy to find",
    (role) => {
      const requestHref = `/${role}/data-requests`;
      const utilities = accountUtilities(role).map((item) => item.href);
      const records = workSections[role].flatMap((section) =>
        section.pages.map((page) => page.href)
      );
      expect(holdsRoute(requestHref), `${requestHref} opens a page`).toBe(true);
      expect(
        utilities.includes(requestHref) || records.includes(requestHref),
        `${requestHref} stays easy to find`
      ).toBe(true);
    }
  );

  it("holds the role names the shell shows", () => {
    expect(roleLabels).toStrictEqual({
      admin: "Admin",
      adviser: "OJT Adviser",
      auditor: "Company Auditor",
      employer: "Employer",
      student: "Student",
    });
  });

  it("marks the School setup section for a deep admin page", () => {
    expect(
      sectionOfPath("admin", "/admin/section-courses/sample-record")?.label
    ).toBe("School setup");
    expect(sectionOfPath("admin", "/admin/holidays")?.label).toBe(
      "School setup"
    );
  });

  it("marks no section outside the role", () => {
    expect(sectionOfPath("student", "/admin")).toBeNull();
  });
});
