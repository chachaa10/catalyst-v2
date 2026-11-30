<script lang="ts">
  import { getContext } from "svelte";
  import type { Snippet } from "svelte";

  import { cn } from "#lib/utils.js";
  import type { IconComponent } from "./types.js";

  interface PageMark {
    current: IconComponent;
  }

  let {
    title,
    description,
    actions,
    breadcrumb,
    icon,
    class: className,
  }: {
    title: string;
    description?: string;
    actions?: Snippet;
    breadcrumb?: Snippet;
    icon?: IconComponent;
    class?: string;
  } = $props();

  // The admin shell provides a page mark through context. Other roles leave it
  // empty, so the header keeps its plain title.
  const pageMark = getContext<PageMark | undefined>("admin-page-icon");
  const mark = $derived(icon ?? pageMark?.current);
</script>

<header class={cn("flex flex-col gap-4 border-b border-border pb-6", className)}>
  {#if breadcrumb}
    {@render breadcrumb()}
  {/if}

  <div
    class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
  >
    <div class="flex min-w-0 items-start gap-3">
      {#if mark}
        {@const Mark = mark}
        <span
          class="mt-0.5 grid size-10 shrink-0 place-items-center rounded-lg bg-group-soft text-group-ink"
          aria-hidden="true"
        >
          <Mark class="size-5" />
        </span>
      {/if}

      <div class="min-w-0">
        <h1
          class="text-[1.75rem] leading-9 font-bold tracking-[-0.02em] text-foreground text-balance"
        >
          {title}
        </h1>

        {#if description}
          <p class="mt-1.5 max-w-[70ch] text-base leading-6 text-muted-foreground">
            {description}
          </p>
        {/if}
      </div>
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
