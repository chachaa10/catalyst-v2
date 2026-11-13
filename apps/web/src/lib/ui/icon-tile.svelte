<script lang="ts">
  import { accentTile } from "./accent.ts"

  import Icon from "./icon.svelte"

  import { iconTileSizes } from "./models.js"
  import type { IconTileProps } from "./models.js"

  let { name, accent = "blue", size = "md", class: className = "" }: IconTileProps =
    $props()

  const style = $derived(iconTileSizes[size])
</script>

<span
  class="grid shrink-0 place-items-center {style.box} {accentTile[accent]} {className}"
  aria-hidden="true"
>
  <Icon {name} class={style.icon} />
</span>
