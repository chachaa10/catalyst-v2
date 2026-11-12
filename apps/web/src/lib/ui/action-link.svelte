<script lang="ts">
  import type { Accent } from "./accent.ts"
  import Icon from "./icon.svelte"
  import IconTile from "./icon-tile.svelte"
  import type { IconName } from "./icons.ts"

  interface ActionLinkProps {
    description: string
    href: string
    label: string
    icon: IconName
    accent?: Accent
  }

  let {
    description,
    href,
    label,
    icon,
    accent = "blue",
  }: ActionLinkProps = $props()
</script>

<a
  {href}
  class="group flex items-start gap-3 rounded-panel border border-lcc-line/70 bg-lcc-paper p-4 transition-colors duration-[160ms] ease-lcc hover:border-lcc-cobalt/40 hover:bg-lcc-chalk/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt"
>
  <IconTile name={icon} {accent} size="md" />
  <span class="min-w-0 flex-1">
    <span class="block text-[15px] font-semibold leading-5 text-lcc-ink">
      {label}
    </span>
    <span class="mt-1 block text-[13px] leading-5 text-lcc-stone">
      {description}
    </span>
  </span>
  <Icon
    name="chevron-right"
    class="mt-1 size-4 shrink-0 text-lcc-cobalt-deep motion-safe:transition-transform motion-safe:duration-[160ms] motion-safe:ease-lcc motion-safe:group-hover:translate-x-0.5"
  />
</a>
