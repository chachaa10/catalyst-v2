<script lang="ts">
  import CalendarIcon from "@lucide/svelte/icons/calendar";
  import {
    CalendarDate,
    DateFormatter,
    getLocalTimeZone,
    today,
  } from "@internationalized/date";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Calendar } from "#lib/components/ui/calendar/index.js";
  import * as Popover from "#lib/components/ui/popover/index.js";
  import { cn } from "#lib/utils.js";

  interface CalendarForwardedProps {
    maxValue?: CalendarDate;
    minValue?: CalendarDate;
    value?: CalendarDate;
  }

  let {
    value = $bindable(""),
    id,
    name,
    placeholder = "Pick a date",
    disabled = false,
    invalid = false,
    min,
    max,
    captionLayout = "dropdown",
    class: className,
    onValueChange,
  }: {
    value?: string;
    id: string;
    name: string;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    min?: string;
    max?: string;
    captionLayout?: "dropdown" | "dropdown-months" | "dropdown-years" | "label";
    class?: string;
    onValueChange?: (value: string) => void;
  } = $props();

  const isoDay = /^\d{4}-\d{2}-\d{2}$/u;
  const formatter = new DateFormatter("en-PH", { dateStyle: "long" });

  
  const toDay = (text: string | undefined) => {
    if (!text || !isoDay.test(text)) {
      return;
    }

    const [year, month, day] = text.split("-").map(Number);

    if (year === undefined || month === undefined || day === undefined) {
      return;
    }

    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

    if (month < 1 || month > 12 || day < 1 || day > lastDay) {
      return;
    }

    return new CalendarDate(year, month, day);
  };

  const selected = $derived(toDay(value));
  const minDay = $derived(toDay(min));
  const maxDay = $derived(toDay(max));

  const display = $derived(
    selected ? formatter.format(selected.toDate(getLocalTimeZone())) : ""
  );

  
  const firstView = $derived.by(() => {
    if (selected) {
      return selected;
    }

    const current = today(getLocalTimeZone());

    if (minDay && current.compare(minDay) < 0) {
      return minDay;
    }

    if (maxDay && current.compare(maxDay) > 0) {
      return maxDay;
    }

    return current;
  });

  const calendarProps = $derived.by(() => {
    const props: CalendarForwardedProps = {};

    if (maxDay !== undefined) {
      props.maxValue = maxDay;
    }

    if (minDay !== undefined) {
      props.minValue = minDay;
    }

    if (selected !== undefined) {
      props.value = selected;
    }

    return props;
  });

  let open = $state(false);
</script>

<input name={name} type="hidden" value={value} />

<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button
        {...props}
        {id}
        {disabled}
        aria-invalid={invalid ? true : undefined}
        class={cn(
          "w-full justify-start text-start font-normal",
          !display && "text-muted-foreground",
          className
        )}
        type="button"
        variant="outline"
      >
        <CalendarIcon data-icon="inline-start" />
        {display || placeholder}
      </Button>
    {/snippet}
  </Popover.Trigger>

  <Popover.Content align="start" class="w-auto overflow-hidden p-0">
    <Calendar
      {captionLayout}
      {...calendarProps}
      onValueChange={(next) => {
        value = next ? next.toString().slice(0, 10) : "";
        onValueChange?.(value);
        open = false;
      }}
      placeholder={firstView}
      type="single"
    />
  </Popover.Content>
</Popover.Root>
