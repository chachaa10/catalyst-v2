<script lang="ts">
  import { untrack } from "svelte"

  import { Content, List, Root, Trigger } from "#lib/components/ui/tabs/index.js"

  import { Badge } from "#lib/components/ui/badge/index.js"

  import Icon from "./icon.svelte"

  import { tabIconClass } from "./models.js"
  import type { TabsProps } from "./models.js"

  let { label, tabs }: TabsProps = $props()

  let value = $state(untrack(() => tabs[0]?.id ?? ""))
</script>

<Root aria-label={label} bind:value>
  <List>
    {#each tabs as tab (tab.id)}
      <Trigger value={tab.id}>
        {#if tab.icon}
          <Icon name={tab.icon} class="size-4 {tabIconClass(tab.accent)}" />
        {/if}

        <span>{tab.label}</span>

        {#if tab.count !== undefined}
          <Badge variant="secondary">{tab.count}</Badge>
        {/if}
      </Trigger>
    {/each}
  </List>

  {#each tabs as tab (tab.id)}
    <Content value={tab.id}>{@render tab.panel()}</Content>
  {/each}
</Root>
