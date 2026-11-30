<script lang="ts">
  import Icon from "./icon.svelte"

  import IconTile from "./icon-tile.svelte"

  import type { ActionLinkProps } from "./models.js"

  let { description, href, label, icon, accent = "blue" }: ActionLinkProps = $props()
</script>

<a
  {href}
  class="group flex items-start gap-3 rounded-panel border border-border/70 bg-card p-4 transition-colors duration-[160ms] ease-lcc hover:border-primary/40 hover:bg-background/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
>
  <IconTile name={icon} {accent} size="md" />

  <span class="min-w-0 flex-1">
    <span class="block text-[15px] font-semibold leading-5 text-foreground">{label}</span>

    <span class="mt-1 block text-[13px] leading-5 text-muted-foreground">{description}</span>
  </span>

  <Icon
    name="chevron-right"
    class="mt-1 size-4 shrink-0 text-primary-ink motion-safe:transition-transform motion-safe:duration-[160ms] motion-safe:ease-lcc motion-safe:group-hover:translate-x-0.5"
  />
</a>
