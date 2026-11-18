<script lang="ts">
  import type { Snippet } from "svelte";

  import { cn } from "#lib/utils.js";

  let {
    children,
    class: className,
  }: {
    children: Snippet;
    class?: string;
  } = $props();
</script>

<div
  class={cn(
    "sticky bottom-0 z-10 -mx-4 flex flex-col-reverse gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none [&>*]:w-full sm:[&>*]:w-auto",
    className
  )}
>
  {@render children()}
</div>
