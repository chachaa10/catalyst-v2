export const roleKeys = [
  "admin",
  "adviser",
  "company_manager",
  "employer",
  "student",
] as const;

export type RoleKey = (typeof roleKeys)[number];

export const roleLabels: Record<RoleKey, string> = {
  admin: "Admin",
  adviser: "OJT Adviser",
  company_manager: "Company Manager",
  employer: "Employer",
  student: "Student",
};

export type WorkNavIcon =
  | "book-open"
  | "briefcase"
  | "building"
  | "clipboard-list"
  | "clock"
  | "file-text"
  | "graduation-cap"
  | "inbox"
  | "layout-dashboard"
  | "users";

interface WorkPage {
  href: string;
  label: string;
}

export interface WorkSection {
  extraPrefixes?: readonly string[];

  href: string;
  icon: WorkNavIcon;

  id: string;
  label: string;

  pages: readonly WorkPage[];
}

const page = (href: string, label: string) => ({ href, label });

export const workSections: Record<RoleKey, readonly WorkSection[]> = {
  admin: [
    {
      href: "/admin",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/admin", "Home")],
    },
    {
      href: "/admin/terms",
      icon: "book-open",
      id: "setup",
      label: "School setup",
      pages: [
        page("/admin/terms", "Terms"),
        page("/admin/sections", "Sections"),
        page("/admin/section-courses", "Section courses"),
        page("/admin/courses", "Courses"),
      ],
    },
    {
      extraPrefixes: ["/admin/settings"],
      href: "/admin/students",
      icon: "users",
      id: "people",
      label: "People",
      pages: [
        page("/admin/students", "Students"),
        page("/admin/staff", "Staff accounts"),
        page("/admin/permissions", "Permission matrix"),
      ],
    },
    {
      href: "/admin/companies",
      icon: "building",
      id: "companies",
      label: "Companies",
      pages: [
        page("/admin/companies", "Companies"),
        page("/admin/memberships", "Memberships"),
        page("/admin/verification", "Verification cases"),
      ],
    },
    {
      href: "/admin/placements",
      icon: "clipboard-list",
      id: "records",
      label: "Records",
      pages: [
        page("/admin/placements", "Placements"),
        page("/admin/audit", "Audit trail"),
        page("/admin/reports", "Reports"),
        page("/admin/data-requests", "Data requests"),
      ],
    },
  ],
  adviser: [
    {
      href: "/adviser",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/adviser", "Home")],
    },
    {
      href: "/adviser/reviews",
      icon: "inbox",
      id: "reviews",
      label: "Reviews",
      pages: [
        page("/adviser/reviews", "Review queue"),
        page("/adviser/placements", "Students and folders"),
        page("/adviser/war", "Weekly report queue"),
      ],
    },
    {
      href: "/adviser/sections",
      icon: "graduation-cap",
      id: "students",
      label: "Students",
      pages: [page("/adviser/sections", "Section courses")],
    },
    {
      href: "/adviser/templates",
      icon: "book-open",
      id: "forms",
      label: "School forms",
      pages: [
        page("/adviser/templates", "School forms"),
        page("/adviser/announcements", "Announcements"),
      ],
    },
    {
      href: "/adviser/programs",
      icon: "clock",
      id: "hours",
      label: "Hours targets",
      pages: [page("/adviser/programs", "Program hours target")],
    },
  ],
  company_manager: [
    {
      href: "/company-manager",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/company-manager", "Home")],
    },
    {
      href: "/company-manager/queue",
      icon: "inbox",
      id: "reviews",
      label: "Reviews",
      pages: [page("/company-manager/queue", "Review requests")],
    },
  ],
  employer: [
    {
      href: "/employer",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/employer", "Home")],
    },
    {
      href: "/employer/company",
      icon: "building",
      id: "company",
      label: "Company",
      pages: [page("/employer/company", "Company record")],
    },
    {
      href: "/employer/postings",
      icon: "briefcase",
      id: "openings",
      label: "Openings",
      pages: [page("/employer/postings", "Openings")],
    },
    {
      href: "/employer/applications",
      icon: "file-text",
      id: "applications",
      label: "Applications",
      pages: [page("/employer/applications", "Applications")],
    },
    {
      href: "/employer/placements",
      icon: "users",
      id: "hosted",
      label: "Hosted students",
      pages: [page("/employer/placements", "Hosted students")],
    },
  ],
  student: [
    {
      href: "/student",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/student", "Home")],
    },
    {
      href: "/student/postings",
      icon: "briefcase",
      id: "internships",
      label: "Internships",
      pages: [
        page("/student/postings", "Explore internships"),
        page("/student/saved", "Saved"),
        page("/student/applications", "My applications"),
        page("/student/external", "External internship"),
      ],
    },
    {
      href: "/student/placement",
      icon: "clipboard-list",
      id: "ojt",
      label: "My OJT",
      pages: [
        page("/student/placement", "My placement"),
        page("/student/requirements", "Requirements"),
        page("/student/journal", "Daily journal"),
        page("/student/time-records", "Time records"),
        page("/student/war", "Weekly reports"),
        page("/student/records", "OJT records"),
      ],
    },
    {
      href: "/student/templates",
      icon: "book-open",
      id: "resources",
      label: "Resources",
      pages: [
        page("/student/templates", "Forms and templates"),
        page("/student/announcements", "Announcements"),
        page("/student/requests", "Help and requests"),
      ],
    },
  ],
};

const utilitiesForRole: Record<RoleKey, readonly WorkPage[]> = {
  admin: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  adviser: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  company_manager: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  employer: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  student: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
    page("/student/data-requests", "Data requests"),
  ],
};

export const accountUtilities = (role: RoleKey) => utilitiesForRole[role];

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export const sectionOfPath = (role: RoleKey, pathname: string) => {
  const matches = workSections[role].flatMap((section) =>
    [
      section.href,
      ...section.pages.map((item) => item.href),
      ...(section.extraPrefixes ?? []),
    ].flatMap((href) => (isWithin(pathname, href) ? [{ href, section }] : []))
  );

  const [best] = matches.toSorted(
    (left, right) => right.href.length - left.href.length
  );

  return best?.section ?? null;
};

export const isCurrentPage = (pathname: string, href: string) =>
  pathname === href;
