<script lang="ts">
  import type { Snippet } from "svelte";

  import { cn } from "#lib/utils.js";

  let {
    title,
    description,
    actions,
    breadcrumb,
    class: className,
  }: {
    title: string;
    description?: string;
    actions?: Snippet;
    breadcrumb?: Snippet;
    class?: string;
  } = $props();
</script>

<header class={cn("flex flex-col gap-4", className)}>
  {#if breadcrumb}
    {@render breadcrumb()}
  {/if}

  <div
    class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
  >
    <div class="min-w-0">
      <h1
        class="text-2xl font-semibold tracking-[-0.01em] text-foreground text-balance"
      >
        {title}
      </h1>

      {#if description}
        <p class="mt-1 max-w-[70ch] text-[15px] leading-6 text-muted-foreground">
          {description}
        </p>
      {/if}
    </div>

    {#if actions}
      <div
        class="flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
      >
        {@render actions()}
      </div>
    {/if}
  </div>
</header>
