<script lang="ts">
  import FunnelIcon from "@lucide/svelte/icons/funnel"

  import { Button } from "#lib/components/ui/button/index.js"
  import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.js"

  let {
    label,
    options,
    value,
    format = (text: string) => text,
    onSelect,
  }: {
    label: string
    options: { count: number; value: string }[]
    value: string
    format?: (value: string) => string
    onSelect: (value: string) => void
  } = $props()

  const allValue = "__all__"
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button
        {...props}
        variant={value === "" ? "outline" : "secondary"}
        size="sm"
        aria-label={value === ""
          ? `Filter by ${label}`
          : `${label}: ${format(value)}`}
      >
        <FunnelIcon class="size-3.5" aria-hidden="true" />
        <span class="max-w-40 truncate">
          {value === "" ? label : `${label}: ${format(value)}`}
        </span>
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>

  <DropdownMenu.Content align="start" class="max-h-80 w-60 overflow-y-auto">
    <DropdownMenu.RadioGroup
      value={value === "" ? allValue : value}
      onValueChange={(next) => onSelect(next === allValue ? "" : next)}
    >
      <DropdownMenu.RadioItem value={allValue} closeOnSelect>
        All
      </DropdownMenu.RadioItem>
      <DropdownMenu.Separator />
      {#each options as option (option.value)}
        <DropdownMenu.RadioItem value={option.value} closeOnSelect>
          <span class="min-w-0 flex-1 truncate">{format(option.value)}</span>
          <span class="text-[13px] tabular-nums text-muted-foreground">
            {option.count}
          </span>
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
