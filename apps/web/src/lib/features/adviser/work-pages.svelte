<script lang="ts">
  import { Button } from "#lib/components/ui/button/index.js";

  let { links, label }: {
    links: { previous: string | null; next: string | null; page: number };
    label: string;
  } = $props();
</script>

{#if links.previous || links.next}
  <nav aria-label={label} class="flex items-center justify-end gap-3">
    {#if links.previous}<Button variant="outline" href={links.previous}>Previous</Button>{/if}
    <span class="text-sm">Page {links.page}</span>
    {#if links.next}<Button variant="outline" href={links.next}>Next</Button>{/if}
  </nav>
{/if}
