<script lang="ts">
  import RoleShell from "../../../components/role-shell.svelte";
  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();

  interface NavItem {
    href: string;
    label: string;
  }

  interface NavGroup {
    items: NavItem[];
    label: string;
  }

  const navGroups: NavGroup[] = [
    { items: [{ href: "/employer", label: "Dashboard" }], label: "Overview" },
    {
      items: [{ href: "/employer/company", label: "Company record" }],
      label: "Company"
    },
    {
      items: [
        { href: "/employer/postings", label: "Postings" },
        { href: "/employer/applications", label: "Applications" }
      ],
      label: "Recruitment"
    },
    {
      items: [{ href: "/employer/placements", label: "Hosted students" }],
      label: "Placements"
    }
  ];
</script>

<svelte:head>
  <title>Employer · Catalyst</title>
</svelte:head>

<RoleShell roleLabel="Employer" user={data.user} {navGroups}>
  {@render children()}
</RoleShell>
