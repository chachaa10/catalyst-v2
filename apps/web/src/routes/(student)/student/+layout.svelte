<script lang="ts">
  import RoleShell from "../../../components/role-shell.svelte";
  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
  <title>Student · Catalyst</title>
</svelte:head>

<RoleShell role="student" user={data.user}>
  {@render children()}
</RoleShell>
