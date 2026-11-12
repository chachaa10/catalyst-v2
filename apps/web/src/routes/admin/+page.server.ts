import type { PageServerLoad } from "./$types";

interface DashboardCard {
  description: string;
  href: string | null;
  label: string;
  phase: string;
  value: string;
}

export const load = (() => {
  const cards: DashboardCard[] = [
    {
      description: "The term that accepts records today.",
      href: null,
      label: "Active term",
      phase: "A",
      value: "None yet",
    },
    {
      description: "Live counts are not connected yet.",
      href: null,
      label: "Students",
      phase: "A",
      value: "—",
    },
    {
      description: "Live counts are not connected yet.",
      href: null,
      label: "Advisers",
      phase: "A",
      value: "—",
    },
    {
      description: "Live counts are not connected yet.",
      href: null,
      label: "Auditors",
      phase: "A",
      value: "—",
    },
  ];

  return { cards };
}) satisfies PageServerLoad;
