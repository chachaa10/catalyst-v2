<script lang="ts">
  import { StudentShell } from "#lib/components/student/index.js";

  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
  <title>Student · Catalyst</title>
</svelte:head>

<StudentShell user={data.user}>
  {@render children()}
</StudentShell>
