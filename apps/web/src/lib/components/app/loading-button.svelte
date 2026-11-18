<script lang="ts">
  import type { Snippet } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import type { ButtonProps } from "#lib/components/ui/button/index.js";
  import { Spinner } from "#lib/components/ui/spinner/index.js";
  import { cn } from "#lib/utils.js";

  let {
    loading = false,
    loadingLabel,
    disabled,
    class: className,
    children,
    ...restProps
  }: Omit<ButtonProps, "children"> & {
    loading?: boolean;
    loadingLabel?: string;
    children: Snippet;
  } = $props();
</script>

<Button
  {...restProps}
  {disabled}
  aria-busy={loading}
  class={cn(loading && "cursor-wait", className)}
>
  {#if loading}
    <Spinner class="size-4" aria-hidden="true" />
    {#if loadingLabel}
      <span>{loadingLabel}</span>
    {:else}
      {@render children()}
    {/if}
  {:else}
    {@render children()}
  {/if}
</Button>
