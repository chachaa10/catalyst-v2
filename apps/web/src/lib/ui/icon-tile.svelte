<script lang="ts">
  import { accentTile } from "./accent.ts"
  import type { Accent } from "./accent.ts"
  import Icon from "./icon.svelte"
  import type { IconName } from "./icons.ts"

  let {
    name,
    accent = "blue",
    size = "md",
    class: className = "",
  }: {
    name: IconName
    accent?: Accent
    size?: "sm" | "md" | "lg"
    class?: string
  } = $props()

  const sizes = {
    lg: { box: "size-12 rounded-xl", icon: "size-5" },
    md: { box: "size-10 rounded-lg", icon: "size-4.5" },
    sm: { box: "size-8 rounded-lg", icon: "size-4" },
  }

  const style = $derived(sizes[size])
</script>

<span
  class="grid shrink-0 place-items-center {style.box} {accentTile[accent]} {className}"
  aria-hidden="true"
>
  <Icon name={name} class={style.icon} />
</span>
