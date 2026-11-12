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
    { items: [{ href: "/student", label: "Dashboard" }], label: "Overview" },
    {
      items: [
        { label: "Postings" },
        { label: "Applications" },
        { label: "Interviews" },
        { label: "Offers" },
        { label: "Placement" },
        { label: "Time entries" },
        { label: "Weekly reports" }
      ],
      label: "OJT"
    },
    {
      items: [
        { label: "Profile" },
        { label: "Evaluations" },
        { label: "Progress report" },
        { label: "Data requests" }
      ],
      label: "Records"
    }
  ];
</script>

<svelte:head>
  <title>Student · Catalyst</title>
</svelte:head>

<RoleShell {navGroups} roleLabel="Student" user={data.user}>
  {@render children()}
</RoleShell>
