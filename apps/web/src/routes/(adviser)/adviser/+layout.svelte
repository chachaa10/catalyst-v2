<!-- ste-disable-next-line paragraph-length -->
<script lang="ts">
  import RoleShell from "../../../components/role-shell.svelte"
  import type { LayoutProps } from "./$types"

  let { data, children }: LayoutProps = $props()

  interface NavItem {
    href?: string
    label: string
  }

  interface NavGroup {
    items: NavItem[]
    label: string
  }

  const navGroups: NavGroup[] = [
    { items: [{ href: "/adviser", label: "Dashboard" }], label: "Overview" },

    { items: [{ label: "Section courses" }, { label: "Students" }], label: "Sections" },

    { items: [{ label: "Placements" }, { label: "Weekly reports" }], label: "Placements" },

    { items: [{ label: "Workload report" }, { label: "Completion report" }], label: "Reports" },
  ]
</script>

<RoleShell navGroups={navGroups} roleLabel="Adviser" user={data.user}>
  {@render children()}
</RoleShell>
