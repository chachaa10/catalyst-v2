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
    { items: [{ href: "/auditor", label: "Dashboard" }], label: "Overview" },
    {
      items: [{ href: "/auditor/queue", label: "Review requests" }],
      label: "Company reviews"
    }
  ];
</script>

<svelte:head>
  <title>Company Auditor · Catalyst</title>
</svelte:head>

<RoleShell roleLabel="Company Auditor" user={data.user} {navGroups}>
  {@render children()}
</RoleShell>
