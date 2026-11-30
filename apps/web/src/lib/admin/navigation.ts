/**
 * The admin breadcrumbs and the section tint. Ticket #42.
 *
 * The five work destinations live in `src/lib/navigation/work-nav.ts`. This
 * module reads that model, so the sidebar, the section bar, and the breadcrumb
 * name the same section.
 */
import { sectionOfPath, workSections } from "#lib/navigation/work-nav.ts";
import type { WorkPage, WorkSection } from "#lib/navigation/work-nav.ts";

import { isOpaqueId } from "./identifiers.ts";

export interface AdminCrumb {
  href?: string;
  label: string;
}

/** The five admin destinations: Home, School setup, People, Companies, Records. */
export const adminSections: readonly WorkSection[] = workSections.admin;

const isWithin = (pathname: string, href: string): boolean =>
  pathname === href || pathname.startsWith(`${href}/`);

/**
 * A form route names its action in the page title. The crumb stops at the list,
 * so the trail never reads "Students > new".
 */
const actionSegments = new Set(["import", "invite", "new"]);

/** The section that owns a path. A Settings route belongs to People. */
export const groupForPath = (pathname: string): string =>
  sectionOfPath("admin", pathname)?.id ?? "home";

/** The page of the section that holds a path, or null for a detail route. */
const pageForPath = (
  section: WorkSection,
  pathname: string
): WorkPage | null => {
  const [match] = section.pages
    .filter((page) => isWithin(pathname, page.href))
    .toSorted((left, right) => right.href.length - left.href.length);
  return match ?? null;
};

export const buildBreadcrumbs = (pathname: string): AdminCrumb[] => {
  const crumbs: AdminCrumb[] = [{ href: "/admin", label: "Admin" }];
  const section = sectionOfPath("admin", pathname);
  if (!section || section.href === "/admin") {
    return crumbs;
  }

  crumbs.push({ label: section.label });
  const page = pageForPath(section, pathname);
  if (!page) {
    return crumbs;
  }
  if (page.label !== section.label) {
    crumbs.push({ href: page.href, label: page.label });
  }

  const rest = pathname.slice(page.href.length).split("/").filter(Boolean);
  for (const segment of rest) {
    const label = decodeURIComponent(segment);
    // A detail route ends in a row id. The page heading already names the
    // record, so the crumb stops at the list page.
    if (isOpaqueId(label) || actionSegments.has(label.toLowerCase())) {
      continue;
    }
    crumbs.push({ label });
  }
  return crumbs;
};
