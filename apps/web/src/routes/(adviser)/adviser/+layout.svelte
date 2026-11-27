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
    { items: [{ href: "/adviser", label: "Dashboard" }], label: "Overview" },
    {
      items: [
        { href: "/adviser/reviews", label: "Reviews" },
        { href: "/adviser/placements", label: "Students and folders" },
        { href: "/adviser/war", label: "Weekly reports" },
        { href: "/adviser/sections", label: "Section courses" }
      ],
      label: "Review queues"
    },
    {
      items: [
        { href: "/adviser/templates", label: "School forms" },
        { href: "/adviser/announcements", label: "Announcements" },
        { href: "/adviser/programs", label: "Program hours target" }
      ],
      label: "School setup"
    }
  ];
</script>

<svelte:head>
  <title>OJT Adviser · Catalyst</title>
</svelte:head>

<RoleShell {navGroups} roleLabel="OJT Adviser" user={data.user}>
  {@render children()}
</RoleShell>
