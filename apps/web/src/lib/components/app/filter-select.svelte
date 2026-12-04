<script lang="ts">
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from "#lib/components/ui/select/index.js";
  import { cn } from "#lib/utils.js";

  let {
    value = $bindable(""),
    options,
    name,
    id,
    class: className,
    label,
    disabled = false,
    placeholder,
    onValueChange,
  }: {
    value?: string;
    options: { label: string; value: string }[];
    name?: string;
    id?: string;
    class?: string;
    label?: string;
    disabled?: boolean;
    placeholder?: string;
    onValueChange?: (value: string) => void;
  } = $props();

  const emptyLabel = $derived(
    options.find((option) => option.value === "")?.label
  );

  const resolvedPlaceholder = $derived(
    placeholder ?? emptyLabel ?? "Select one"
  );
</script>

<Select
  type="single"
  {name}
  {disabled}
  {onValueChange}
  items={options}
  bind:value
>
  <SelectTrigger
    {id}
    aria-label={label}
    class={cn("h-12 w-full data-[size=default]:h-12", className)}
    data-slot="filter-select-trigger"
  >
    <SelectValue placeholder={resolvedPlaceholder} />
  </SelectTrigger>

  <SelectContent>
    {#each options as option (option.value)}
      <SelectItem label={option.label} value={option.value}>
        {option.label}
      </SelectItem>
    {/each}
  </SelectContent>
</Select>
