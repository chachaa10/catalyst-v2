<script lang="ts">
  import Evaluation from "#lib/features/ojt/evaluation.svelte";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Performance evaluation · Catalyst</title></svelte:head>
<Evaluation {...data} {form} />
