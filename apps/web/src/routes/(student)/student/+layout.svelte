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
    { items: [{ href: "/student", label: "Dashboard" }], label: "Overview" },
    {
      items: [
        { href: "/student/postings", label: "Postings" },
        { href: "/student/applications", label: "Applications" },
        { href: "/student/placement", label: "Initial folder" },
        { href: "/student/journal", label: "Journal" },
        { href: "/student/war", label: "Weekly reports" },
        { href: "/student/records", label: "OJT records" }
      ],
      label: "OJT"
    },
    {
      items: [
        { href: "/student/templates", label: "Forms and instructions" },
        { href: "/student/data-requests", label: "Data requests" }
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
