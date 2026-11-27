<script lang="ts">
  import { cn } from "#lib/utils.js";
  import { isCurrentPage } from "./work-nav.ts";
  import type { WorkSection } from "./work-nav.ts";

  interface Props {
    section: WorkSection | null;
    pathname: string;
  }

  let { pathname, section }: Props = $props();
</script>

<!-- The pages of one section. An old link keeps its place in this bar. -->
{#if section && section.pages.length > 1}
  <nav
    aria-label={`${section.label} pages`}
    class="mb-6 flex flex-wrap items-center gap-1 border-b border-border pb-2"
  >
    {#each section.pages as item (item.href)}
      {@const current = isCurrentPage(pathname, item.href)}
      <a
        href={item.href}
        aria-current={current ? "page" : undefined}
        class={cn(
          "inline-flex min-h-11 items-center rounded-lg px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          current
            ? "bg-primary-soft font-semibold text-primary-ink"
            : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        {item.label}
      </a>
    {/each}
  </nav>
{/if}
