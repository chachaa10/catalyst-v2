<script lang="ts">
  import { getContext } from "svelte";
  import type { Snippet } from "svelte";

  import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
  } from "#lib/components/ui/empty/index.js";
  import { cn } from "#lib/utils.js";
  import type { IconComponent } from "./types.js";

  interface PageMark {
    current: IconComponent;
  }

  let {
    title,
    description,
    icon,
    action,
    class: className,
  }: {
    title: string;
    description?: string;
    icon?: IconComponent;
    action?: Snippet;
    class?: string;
  } = $props();

  const pageMark = getContext<PageMark | undefined>("admin-page-icon");
  const mark = $derived(icon ?? pageMark?.current);
</script>

<Empty class={cn("border border-dashed border-border bg-card", className)}>
  <EmptyHeader>
    {#if mark}
      {@const Icon = mark}
      <EmptyMedia variant="icon" class="bg-group-soft text-group-ink">
        <Icon class="size-4" aria-hidden="true" />
      </EmptyMedia>
    {/if}
    <EmptyTitle>{title}</EmptyTitle>
    {#if description}
      <EmptyDescription>{description}</EmptyDescription>
    {/if}
  </EmptyHeader>

  {#if action}
    <EmptyContent>
      <div class="flex flex-wrap items-center justify-center gap-2">
        {@render action()}
      </div>
    </EmptyContent>
  {/if}
</Empty>
