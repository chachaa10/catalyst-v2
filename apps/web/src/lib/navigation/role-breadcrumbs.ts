import type { AppBreadcrumb } from "#lib/components/app/types.ts";

import {
  accountUtilities,
  roleLabels,
  sectionOfPath,
  workSections,
} from "./work-nav.ts";
import type { RoleKey } from "./work-nav.ts";

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const humanize = (value: string) =>
  value
    .split(/[-_]+/u)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");

const longestMatch = <Item extends { href: string }>(
  items: readonly Item[],
  pathname: string
) =>
  items
    .toSorted((left, right) => right.href.length - left.href.length)
    .find((item) => isWithin(pathname, item.href));

export const roleBreadcrumbs = (role: RoleKey, pathname: string) => {
  const trail: AppBreadcrumb[] = [{ label: roleLabels[role] }];
  const utility = longestMatch(accountUtilities(role), pathname);

  if (utility) {
    trail.push({ label: utility.label });

    return trail;
  }

  const section = sectionOfPath(role, pathname);
  const sections = workSections[role];

  const page = longestMatch(
    sections.flatMap((item) => item.pages),
    pathname
  );

  if (
    section &&
    section.id !== "home" &&
    (!page || page.label !== section.label)
  ) {
    trail.push({ label: section.label });
  }

  if (page && page.label !== roleLabels[role]) {
    const last = trail.at(-1);

    if (last?.label !== page.label) {
      trail.push({ label: page.label });
    }
  }

  if (trail.length === 1) {
    const segment = pathname
      .split("/")
      .findLast((part) => part.length > 0);

    if (segment !== undefined && segment.length > 0) {
      trail.push({ label: humanize(segment) });
    }
  }

  return trail;
};
