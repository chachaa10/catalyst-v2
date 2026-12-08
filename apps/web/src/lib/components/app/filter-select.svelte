<script lang="ts">
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from "#lib/components/ui/select/index.js";
  import { cn } from "#lib/utils.js";

  interface SelectForwardedProps {
    name?: string;
    onValueChange?: (value: string) => void;
  }

  interface TriggerForwardedProps {
    id?: string;
    "aria-label"?: string;
  }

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

  const selectProps = $derived.by(() => {
    const props: SelectForwardedProps = {};

    if (name !== undefined) {
      props.name = name;
    }

    if (onValueChange !== undefined) {
      props.onValueChange = onValueChange;
    }

    return props;
  });

  const triggerProps = $derived.by(() => {
    const props: TriggerForwardedProps = {};

    if (id !== undefined) {
      props.id = id;
    }

    if (label !== undefined) {
      props["aria-label"] = label;
    }

    return props;
  });
</script>

<Select
  type="single"
  {...selectProps}
  {disabled}
  items={options}
  bind:value
>
  <SelectTrigger
    {...triggerProps}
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
