<script lang="ts">
  import Button from "#lib/components/ui/button/button.svelte"
  import { buttonSizeMap, buttonVariantMap } from "./models.js"
  import type { ButtonProps } from "./models.js"

  let {
    children,
    href,
    variant = "primary",
    size = "md",
    type = "button",
    disabled = false,
    // Style hooks pass last.
    class: className = "",
    onclick,
    title,
    "aria-label": ariaLabel,
  }: ButtonProps = $props()
</script>

<Button
  variant={buttonVariantMap[variant]}
  size={buttonSizeMap[size]}
  {href}
  {type}
  {disabled}
  {title}
  aria-label={ariaLabel}
  {onclick}
  class={className}
>
  {@render children()}
</Button>
