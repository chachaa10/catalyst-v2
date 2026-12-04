import { sectionOfPath, workSections } from "#lib/navigation/work-nav.ts";
import type { WorkSection } from "#lib/navigation/work-nav.ts";

import { isOpaqueId } from "./identifiers.ts";

export interface AdminCrumb {
  href?: string;
  label: string;
}

export const adminSections: readonly WorkSection[] = workSections.admin;

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const actionSegments = new Set(["import", "invite", "new"]);

export const groupForPath = (pathname: string) =>
  sectionOfPath("admin", pathname)?.id ?? "home";

const pageForPath = (section: WorkSection, pathname: string) => {
  const [match] = section.pages
    .filter((page) => isWithin(pathname, page.href))
    .toSorted((left, right) => right.href.length - left.href.length);

  return match ?? null;
};

export const buildBreadcrumbs = (pathname: string) => {
  const crumbs: AdminCrumb[] = [{ href: "/admin", label: "Admin" }];
  const section = sectionOfPath("admin", pathname);

  if (section === null || section.href === "/admin") {
    return crumbs;
  }

  crumbs.push({ label: section.label });
  const page = pageForPath(section, pathname);

  if (page === null) {
    return crumbs;
  }

  if (page.label !== section.label) {
    crumbs.push({ href: page.href, label: page.label });
  }

  const rest = pathname.slice(page.href.length).split("/").filter(Boolean);

  for (const segment of rest) {
    const label = decodeURIComponent(segment);

    if (isOpaqueId(label) || actionSegments.has(label.toLowerCase())) {
      continue;
    }

    crumbs.push({ label });
  }

  return crumbs;
};
