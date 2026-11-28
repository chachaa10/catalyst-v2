<script lang="ts">
  import RoleShell from "../../../components/role-shell.svelte";
  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
  <title>OJT Adviser · Catalyst</title>
</svelte:head>

<RoleShell role="adviser" user={data.user}>
  {@render children()}
</RoleShell>
