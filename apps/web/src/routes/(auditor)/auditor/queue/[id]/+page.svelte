<script lang="ts">
  import type { PageProps } from "./$types";
  import ReviewDetail from "./review-detail.svelte";

  let { data, form }: PageProps = $props();
</script>

<ReviewDetail {data} {form} />
