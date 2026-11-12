<script lang="ts">
  import type { Snippet } from "svelte"

  type Variant = "primary" | "secondary" | "ghost" | "danger"
  type Size = "md" | "sm"

  interface ButtonProps {
    children: Snippet
    href?: string
    variant?: Variant
    size?: Size
    type?: "button" | "submit" | "reset"
    disabled?: boolean
    class?: string
    onclick?: (event: MouseEvent) => void
    title?: string
    "aria-label"?: string
  }

  let {
    children,
    href,
    variant = "primary",
    size = "md",
    type = "button",
    disabled = false,
    class: className = "",
    onclick,
    title,
    "aria-label": ariaLabel,
  }: ButtonProps = $props()

  const base =
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-[160ms] ease-lcc focus-visible:outline-1 focus-visible:outline-offset-0 focus-visible:outline-lcc-cobalt-deep focus-visible:ring-[3px] focus-visible:ring-lcc-cobalt-soft disabled:pointer-events-none disabled:opacity-45"

  const variants: Record<Variant, string> = {
    danger:
      "border border-lcc-error/40 bg-lcc-paper text-lcc-error hover:border-lcc-error/60 hover:bg-lcc-error/5 active:translate-y-px",
    ghost:
      "text-lcc-cobalt-deep hover:bg-lcc-cobalt-soft/60 active:translate-y-px",
    primary:
      "bg-lcc-cobalt text-white hover:bg-lcc-cobalt-deep active:translate-y-px",
    secondary:
      "border border-lcc-line bg-lcc-paper text-lcc-ink hover:border-lcc-stone/50 hover:bg-lcc-chalk active:translate-y-px",
  }

  const sizes: Record<Size, string> = {
    md: "h-12 px-5 text-[15px]",
    sm: "h-11 px-4 text-sm",
  }

  const classes = $derived(
    [base, variants[variant], sizes[size], className].join(" ")
  )
</script>

{#if href}
  <a {href} class={classes} {title} aria-label={ariaLabel} {onclick}>
    {@render children()}
  </a>
{:else}
  <button
    {type}
    class={classes}
    {disabled}
    {title}
    aria-label={ariaLabel}
    {onclick}
  >
    {@render children()}
  </button>
{/if}
