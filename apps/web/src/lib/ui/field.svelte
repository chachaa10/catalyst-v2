<script lang="ts">
  import { Label } from "$lib/components/ui/label/index.js"

  import Icon from "./icon.svelte"

  import type { FieldProps } from "./models.js"

  let {
    children,
    for: htmlFor,
    label,
    error,
    helper,
    optional = false,
    class: className = "",
  }: FieldProps = $props()
</script>

<div class={className}>
  <div class="flex items-baseline gap-2">
    <Label for={htmlFor}>{label}</Label>

    {#if optional}
      <span class="text-xs text-muted-foreground">Optional</span>
    {/if}
  </div>

  <div class="mt-2">{@render children()}</div>

  {#if error}
    <p class="mt-2 flex items-start gap-1.5 text-sm leading-5 text-destructive">
      <Icon name="alert-circle" class="mt-0.5 size-4 shrink-0" />

      <span>{error}</span>
    </p>
  {:else if helper}
    <p class="mt-2 text-sm leading-5 text-muted-foreground">{helper}</p>
  {/if}
</div>
