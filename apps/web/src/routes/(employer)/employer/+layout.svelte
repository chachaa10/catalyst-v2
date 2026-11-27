<script lang="ts">
  import RoleShell from "../../../components/role-shell.svelte";
  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
  <title>Employer · Catalyst</title>
</svelte:head>

<RoleShell role="employer" user={data.user}>
  {@render children()}
</RoleShell>
