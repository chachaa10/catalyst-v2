import Bookmark01Icon from "@hugeicons/core-free-icons/Bookmark01Icon";
import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
import Briefcase02Icon from "@hugeicons/core-free-icons/Briefcase02Icon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
import File02Icon from "@hugeicons/core-free-icons/File02Icon";
import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
import Folder01Icon from "@hugeicons/core-free-icons/Folder01Icon";
import FolderOpenIcon from "@hugeicons/core-free-icons/FolderOpenIcon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
import LayoutTemplateIcon from "@hugeicons/core-free-icons/LayoutTemplateIcon";
import Megaphone01Icon from "@hugeicons/core-free-icons/Megaphone01Icon";
import Notebook01Icon from "@hugeicons/core-free-icons/Notebook01Icon";
import type { IconSvgElement } from "@hugeicons/svelte";

export interface StudentNavItem {
	exact: boolean;
	extraPrefixes: readonly string[];
	href: string;
	icon: IconSvgElement;
	id: string;
	label: string;
}

export interface StudentNavGroup {
	items: readonly StudentNavItem[];
	label: string | null;
}

const item = (
	id: string,
	href: string,
	label: string,
	icon: IconSvgElement,
	options: { exact?: boolean; extraPrefixes?: readonly string[] } = {}
): StudentNavItem => ({
	exact: options.exact ?? false,
	extraPrefixes: options.extraPrefixes ?? [],
	href,
	icon,
	id,
	label,
});

export const studentNav: readonly StudentNavGroup[] = [
	{
		items: [
			item("home", "/student", "Home", Home01Icon, {
				exact: true,
				extraPrefixes: ["/student/schedule"],
			}),
		],
		label: null,
	},
	{
		items: [
			item("postings", "/student/postings", "Explore internships", Compass01Icon, {
				extraPrefixes: ["/student/companies"],
			}),
			item("saved", "/student/saved", "Saved", Bookmark01Icon),
			item("applications", "/student/applications", "My applications", Briefcase01Icon, {
				extraPrefixes: ["/student/offers"],
			}),
			item("external", "/student/external", "External internship", FolderOpenIcon),
		],
		label: "Internships",
	},
	{
		items: [
			item("placement", "/student/placement", "My placement", Briefcase02Icon),
			item("requirements", "/student/requirements", "Requirements", FileCheckIcon),
			item("journal", "/student/journal", "Daily journal", Notebook01Icon),
			item("time-records", "/student/time-records", "Time records", Clock01Icon),
			item("war", "/student/war", "Weekly reports", File02Icon),
			item("records", "/student/records", "OJT records", Folder01Icon),
		],
		label: "My OJT",
	},
	{
		items: [
			item("templates", "/student/templates", "Forms and templates", LayoutTemplateIcon),
			item("announcements", "/student/announcements", "Announcements", Megaphone01Icon),
			item("requests", "/student/requests", "Help and requests", HelpCircleIcon, {
				extraPrefixes: ["/student/concerns"],
			}),
		],
		label: "Resources",
	},
];

export const studentAccountLinks = [
	{ href: "/student/profile", label: "My profile" },
	{ href: "/student/documents", label: "Résumé and documents" },
	{ href: "/student/security", label: "Account security" },
	{ href: "/student/notification-preferences", label: "Notification preferences" },
	{ href: "/student/data-requests", label: "Data privacy requests" },
	{ href: "/privacy", label: "Privacy statement" },
	{ href: "/terms-and-conditions", label: "Terms and conditions" },
] as const;

const within = (pathname: string, prefix: string) =>
	pathname === prefix || pathname.startsWith(`${prefix}/`);

const matchLen = (pathname: string, item: StudentNavItem) => {
	if (item.exact) {
		return within(pathname, item.href) ||
			item.extraPrefixes.some((prefix) => within(pathname, prefix))
			? item.href.length
			: -1;
	}

	const prefixes = [item.href, ...item.extraPrefixes];
	const matched = prefixes.filter((prefix) => within(pathname, prefix));

	if (matched.length === 0) {
		return -1;
	}

	return matched.toSorted((left, right) => right.length - left.length)[0]!.length;
};

export const activeStudentNav = (pathname: string) => {
	let best: { item: StudentNavItem; length: number } | null = null;

	for (const group of studentNav) {
		for (const entry of group.items) {
			const length = matchLen(pathname, entry);

			if (length > (best?.length ?? -1)) {
				best = { item: entry, length };
			}
		}
	}

	return best === null ? null : best.item;
};

const segmentLabels: Record<string, string> = {
	announcements: "Announcements",
	apply: "Apply",
	applications: "My applications",
	companies: "Companies",
	compare: "Compare offers",
	concerns: "Concern",
	data: "Data privacy requests",
	"data-requests": "Data privacy requests",
	documents: "Résumé and documents",
	external: "External internship",
	files: "File",
	inbox: "Inbox",
	journal: "Daily journal",
	new: "New",
	"notification-preferences": "Notification preferences",
	notifications: "Notifications",
	offers: "Offers",
	onboarding: "Welcome",
	placement: "My placement",
	postings: "Explore internships",
	profile: "My profile",
	records: "OJT records",
	requests: "Help and requests",
	requirements: "Requirements",
	saved: "Saved",
	schedule: "Schedule",
	security: "Account security",
	time: "Time records",
	"time-records": "Time records",
	templates: "Forms and templates",
	war: "Weekly reports",
};

export interface StudentCrumb {
	href?: string;
	label: string;
}

const prefixOf = (pathname: string, item: StudentNavItem) => {
	const prefixes = [item.href, ...item.extraPrefixes]
		.filter((prefix) => within(pathname, prefix))
		.toSorted((left, right) => right.length - left.length);

	return prefixes[0] ?? item.href;
};

const isOpaque = (value: string) =>
	/^\d+$/u.test(value) || /^[0-9a-z-]{8,}$/iu.test(value);

export const studentBreadcrumbs = (pathname: string): readonly StudentCrumb[] => {
	if (pathname === "/student" || pathname === "/student/") {
		return [{ label: "Home" }];
	}

	const active = activeStudentNav(pathname);
	const crumbs: StudentCrumb[] = [{ href: "/student", label: "Home" }];

	let remainder = pathname.replace(/^\/student\/?/u, "");

	if (active && active.id !== "home") {
		const prefix = prefixOf(pathname, active);
		const base = prefix.startsWith("/student/") ? prefix.slice("/student/".length) : "";
		crumbs.push({ href: active.href, label: active.label });
		remainder = base.length > 0 ? remainder.slice(base.length) : remainder;
	} else if (active && active.id === "home") {
		if (within(pathname, "/student/schedule")) {
			crumbs.push({ label: "Schedule" });
			remainder = remainder.replace(/^schedule\/?/u, "");
		} else {
			remainder = "";
		}
	}

	const segments = remainder.split("/").filter(Boolean);
	const known = segments.filter((segment) => segmentLabels[segment] !== undefined);

	if (active === null) {
		const first = segments[0];

		if (first !== undefined) {
			const label = segmentLabels[first] ?? "Student";

			if (segments.length === 1) {
				return [...crumbs, { label }];
			}

			crumbs.push({ href: `/student/${first}`, label });
		}
	}

	for (const segment of known) {
		crumbs.push({ label: segmentLabels[segment]! });
	}

	if (segments.length > known.length && segments.at(-1) !== undefined) {
		const last = segments.at(-1)!;

		if (segmentLabels[last] === undefined && isOpaque(last)) {
			crumbs.push({ label: "Details" });
		}
	}

	if (crumbs.length === 1) {
		crumbs.push({ label: segmentLabels[segments[0] ?? ""] ?? "Student" });
	}

	const seen = new Set<string>();

	return crumbs.filter((crumb) => {
		const key = crumb.label;

		if (seen.has(key)) {
			return false;
		}

		seen.add(key);

		return true;
	});
};
