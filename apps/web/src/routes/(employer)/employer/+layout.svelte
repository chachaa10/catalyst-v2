<script lang="ts">
  import RoleShell from "../../../components/role-shell.svelte";
  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();

  interface NavItem {
    href?: string;
    label: string;
  }

  interface NavGroup {
    items: NavItem[];
    label: string;
  }

  const navGroups: NavGroup[] = [
    { items: [{ href: "/employer", label: "Dashboard" }], label: "Overview" },
    {
      items: [
        { label: "Company profile" },
        { label: "Membership" },
        { label: "Verification documents" }
      ],
      label: "Company"
    },
    {
      items: [
        { label: "Postings" },
        { label: "Applications" },
        { label: "Interviews" },
        { label: "Offers" }
      ],
      label: "Internships"
    },
    {
      items: [
        { label: "Placements" },
        { label: "Time entries" },
        { label: "Weekly reports" },
        { label: "Evaluations" },
        { label: "Completion" }
      ],
      label: "Placements"
    },
    {
      items: [{ label: "Company engagement" }],
      label: "Reports"
    }
  ];
</script>

<RoleShell roleLabel="Employer" user={data.user} {navGroups}>
  {@render children()}
</RoleShell>
