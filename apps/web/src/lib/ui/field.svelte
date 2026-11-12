<script lang="ts">
  import type { Snippet } from "svelte"

  interface FieldProps {
    children: Snippet
    for: string
    label: string
    error?: string
    helper?: string
    optional?: boolean
    class?: string
  }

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
    <label for={htmlFor} class="text-sm font-semibold text-lcc-ink">
      {label}
    </label>
    {#if optional}
      <span class="text-xs text-lcc-stone">Optional</span>
    {/if}
  </div>
  <div class="mt-2">{@render children()}</div>
  {#if error}
    <p class="mt-2 flex items-start gap-1.5 text-sm leading-5 text-lcc-error">
      <svg
        class="mt-0.5 size-4 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v4m0 4h.01" stroke-linecap="round" />
      </svg>
      <span>{error}</span>
    </p>
  {:else if helper}
    <p class="mt-2 text-sm leading-5 text-lcc-stone">{helper}</p>
  {/if}
</div>
