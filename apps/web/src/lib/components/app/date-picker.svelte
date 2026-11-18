<script lang="ts">
  import CalendarIcon from "@lucide/svelte/icons/calendar";
  import type { DateValue } from "@internationalized/date";

  import { Calendar } from "#lib/components/ui/calendar/index.js";
  import { Popover, PopoverContent, PopoverTrigger } from "#lib/components/ui/popover/index.js";
  import { cn } from "#lib/utils.js";

  let {
    value = $bindable<DateValue | undefined>(undefined),
    id,
    name,
    label,
    placeholder = "DD MMM YYYY",
    error = "",
    disabled = false,
    minValue,
    maxValue,
    class: className,
  }: {
    value?: DateValue;
    id: string;
    name: string;
    label: string;
    placeholder?: string;
    error?: string;
    disabled?: boolean;
    minValue?: DateValue;
    maxValue?: DateValue;
    class?: string;
  } = $props();

  let open = $state(false);

  const formatter = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "Asia/Manila",
    year: "numeric",
  });

  const display = $derived(value ? formatter.format(value.toDate("Asia/Manila")) : "");
  const inputValue = $derived(value ? value.toString().slice(0, 10) : "");
</script>

<div class={cn("grid gap-1.5", className)}>
  <label for={id} class="text-sm font-semibold text-foreground">{label}</label>

  <input type="hidden" {name} value={inputValue} />

  <Popover bind:open>
    <PopoverTrigger>
      {#snippet child({ props })}
        <button
          {...props}
          {id}
          type="button"
          class={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-3 py-2 text-left text-base transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
            error && "border-destructive",
            !display && "text-muted-foreground"
          )}
          {disabled}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <span>{display || placeholder}</span>
          <CalendarIcon class="size-4 text-muted-foreground" aria-hidden="true" />
        </button>
      {/snippet}
    </PopoverTrigger>

    <PopoverContent class="w-auto p-0" align="start">
      <Calendar
        type="single"
        bind:value
        {minValue}
        {maxValue}
        onValueChange={() => {
          open = false;
        }}
      />
    </PopoverContent>
  </Popover>

  {#if error}
    <p id={`${id}-error`} class="text-[13px] font-medium text-lcc-error" role="alert">
      {error}
    </p>
  {/if}
</div>
