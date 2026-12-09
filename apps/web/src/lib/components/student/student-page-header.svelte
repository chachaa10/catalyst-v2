<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import type { Snippet } from "svelte";

  import { cn } from "#lib/utils.js";

  interface Props {
    actions?: Snippet;
    backHref?: string;
    backLabel?: string;
    class?: string;
    description?: string;
    title: string;
    titleClass?: string;
  }

  let {
    actions,
    backHref,
    backLabel = "Back",
    class: className,
    description,
    title,
    titleClass,
  }: Props = $props();
</script>

<header class={className}>
  {#if backHref}
    <a
      href={backHref}
      class="mb-2 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <ArrowLeft class="size-4 shrink-0" aria-hidden="true" />
      {backLabel}
    </a>
  {/if}

  <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
    <div class="min-w-0 flex-1">
      <h1
        class={cn(
          "text-xl font-semibold tracking-[-0.01em] text-foreground text-balance",
          titleClass
        )}
      >
        {title}
      </h1>

      {#if description}
        <p class="mt-1 max-w-[65ch] text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      {/if}
    </div>

    {#if actions}
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        {@render actions()}
      </div>
    {/if}
  </div>
</header>
