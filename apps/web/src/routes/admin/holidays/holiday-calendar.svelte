<script lang="ts">
  import { addHolidaySchema } from "@catalyst-v2/core/academics/contract";
  import CalendarDaysIcon from "@lucide/svelte/icons/calendar-days";
  import CalendarOffIcon from "@lucide/svelte/icons/calendar-off";
  import CalendarPlusIcon from "@lucide/svelte/icons/calendar-plus";
  import CalendarRangeIcon from "@lucide/svelte/icons/calendar-range";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { tick, untrack } from "svelte";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    DataTable,
    EmptyState,
    LoadingButton,
    SummaryCard,
    UndoBar,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";

  import type { PageProps } from "./$types";
  import { holidayCalendarOptions, writeHolidayCalendar } from "./calendar-query.js";
  import type { HolidayAction, HolidayCalendar, HolidayDate, HolidayFailure } from "./calendar.js";
  import HolidayRemoveForm from "./holiday-remove-form.svelte";
  import type { HolidayUndo } from "./undo.js";

  let { calendar, canUpdate, form, scope, term }: {
    calendar: HolidayCalendar;
    canUpdate: boolean;
    form: PageProps["form"];
    scope: PageProps["data"]["scope"];
    term: NonNullable<PageProps["data"]["term"]>;
  } = $props();

  const client = useQueryClient();
  const queryScope = $derived({ ...scope, termId: term.id });
  const options = $derived(holidayCalendarOptions(client, queryScope, calendar));
  const query = createQuery(() => options);
  const confirmed = $derived(query.data ?? calendar);

  const unchanged = "That holiday is already saved. No changes made.";
  const successText = (holiday: HolidayUndo) => holiday.kind === "added" ? "Holiday added." : "Holiday removed.";
  const initialFailure = untrack(() => form && "error" in form && form.error ? form : null);
  const initialOutcome = untrack(() => form && "outcome" in form ? form.outcome : null);
  const initialStatus = () => {
    if (!initialOutcome) {
      return "";
    }
    return initialOutcome.status === "changed" ? successText(initialOutcome.holiday) : unchanged;
  };
  let failure = $state.raw<HolidayFailure | null>(initialFailure);
  let status = $state(initialStatus());
  let pending = $state(false);
  let undoState = $state<HolidayUndo | null>(null);
  let undoOpen = $state(false);
  let datesHeading: HTMLHeadingElement | undefined;
  let addFormElement: HTMLFormElement | undefined;
  const rememberDatesHeading = (element: HTMLHeadingElement) => {
    datesHeading = element;
    return () => { datesHeading = undefined; };
  };
  const rememberAddForm = (element: HTMLFormElement) => {
    addFormElement = element;
    return () => { addFormElement = undefined; };
  };

  const write = async (action: HolidayAction) => {
    if (pending) {
      return false;
    }
    pending = true;
    status = "Saving holiday change…";
    failure = null;
    undoOpen = false;
    const result = await writeHolidayCalendar(client, options, queryScope, action);
    pending = false;
    if (!result.ok) {
      ({ failure } = result);
      status = "";
      return false;
    }
    if (result.outcome.status === "unchanged") {
      status = unchanged;
      return true;
    }
    status = "";
    undoState = result.outcome.holiday;
    undoOpen = true;
    return true;
  };

  const emptyValues = () => ({ date: "", name: "", termId: term.id });
  const addForm = createForm(() => ({
    defaultValues: initialFailure?.values ?? emptyValues(),
    onSubmit: async ({ formApi, value }) => {
      if (await write({ action: "add", values: value })) {
        formApi.reset(emptyValues());
      }
    },
    onSubmitInvalid: async () => {
      await tick();
      addFormElement?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
    },
    validators: { onBlur: addHolidaySchema, onSubmit: addHolidaySchema },
  }));
  const isSubmitting = addForm.useSelector((state) => state.isSubmitting);

  const onRemove = async (id: string) => {
    datesHeading?.focus();
    await write({ action: "remove", values: { id } });
  };

  const undoNow = async () => {
    if (!undoState) {
      return;
    }
    datesHeading?.focus();
    const { kind, id, date, name, termId } = undoState;
    if (kind === "added") {
      await write({ action: "undoAdd", values: { id } });
      return;
    }
    await write({ action: "undoRemove", values: { date, name, termId } });
  };

  const dayFormatter = new Intl.DateTimeFormat("en-PH", {
    day: "numeric", month: "short", timeZone: "UTC", year: "numeric",
  });
  const weekdayFormatter = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", weekday: "long" });
  const formatDay = (value: string) => dayFormatter.format(new Date(value));
  const formatWeekday = (value: string) => weekdayFormatter.format(new Date(value));

  const columns: DataTableColumn<HolidayDate>[] = [
    { cell: dateCell, header: "Date", key: "date", sortable: true },
    { cell: weekdayCell, header: "Weekday", key: "weekday" },
    { cell: nameCell, header: "Name", key: "name", sortable: true },
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ];
</script>

{#snippet dateCell(holiday: HolidayDate)}
  <span class="text-sm font-medium text-foreground tabular-nums">{formatDay(holiday.date)}</span>
{/snippet}

{#snippet weekdayCell(holiday: HolidayDate)}
  <span class="text-sm text-muted-foreground">{formatWeekday(holiday.date)}</span>
{/snippet}

{#snippet nameCell(holiday: HolidayDate)}
  <span class="text-sm text-foreground">{holiday.name}</span>
{/snippet}

{#snippet actionCell(holiday: HolidayDate)}
  {#if canUpdate}
    <HolidayRemoveForm assignment={scope.assignmentId} disabled={pending} id={holiday.id} {onRemove} />
  {:else}
    <span class="text-[13px] text-muted-foreground">Read only</span>
  {/if}
{/snippet}

{#snippet mobileCard(holiday: HolidayDate)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="font-medium text-foreground">{formatDay(holiday.date)}</p>
        <p class="text-sm text-muted-foreground">{formatWeekday(holiday.date)}</p>
      </div>
      {#if canUpdate}
        {@render actionCell(holiday)}
      {/if}
    </div>
    <p class="text-sm text-foreground">{holiday.name}</p>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description="The school-day count runs on every weekday that is not a holiday. Add the first date."
    title="No holidays in the term"
  />
{/snippet}

<div class="grid gap-3 sm:grid-cols-3">
  <SummaryCard hint={term.name} icon={CalendarRangeIcon} label="Active term" value={term.code.toUpperCase()} />
  <SummaryCard hint="In the active term." icon={CalendarOffIcon} label="Holidays" value={confirmed.holidays.length} />
  <SummaryCard hint="Weekdays that stay outside the weekend, the holidays, and the term breaks." icon={CalendarDaysIcon} label="School days" value={confirmed.schoolDays} />
</div>

{#if canUpdate}
  <section aria-labelledby="holiday-add-title" class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
    <header class="grid gap-1">
      <h2 class="text-xl leading-snug font-semibold" id="holiday-add-title">Add a date</h2>
      <p class="max-w-prose leading-relaxed text-muted-foreground">
        The date sits inside the active term, and one date holds one holiday.
      </p>
    </header>

    <form action="?/add" {@attach rememberAddForm} class="grid w-full gap-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-start" method="post" novalidate onsubmit={(event) => {
      event.preventDefault();
      if (!pending && !addForm.state.isSubmitting) {
        failure = null;
        status = "";
        void addForm.handleSubmit();
      }
    }}>
      <input name="termId" type="hidden" value={term.id} />
      <input name="assignment" type="hidden" value={scope.assignmentId} />

      <addForm.Field name="date">
        {#snippet children(field)}
          {@const errors = failure?.errors?.date ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="holiday-date">Date *</Field.Label>
            <Input aria-describedby={errors.length ? "holiday-date-error" : undefined} aria-invalid={errors.length ? true : undefined} class="h-12" disabled={pending} id="holiday-date" max={term.maxDate} min={term.minDate} name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} required type="date" value={field.state.value} />
            {#if errors.length}
              <Field.Error id="holiday-date-error" errors={errors.map((message) => ({ message }))} />
            {/if}
          </Field.Field>
        {/snippet}
      </addForm.Field>

      <addForm.Field name="name">
        {#snippet children(field)}
          {@const errors = failure?.errors?.name ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="holiday-name">Name *</Field.Label>
            <Input aria-describedby={errors.length ? "holiday-name-error" : undefined} aria-invalid={errors.length ? true : undefined} autocomplete="off" class="h-12" disabled={pending} id="holiday-name" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} placeholder="Founding anniversary" required value={field.state.value} />
            {#if errors.length}
              <Field.Error id="holiday-name-error" errors={errors.map((message) => ({ message }))} />
            {/if}
          </Field.Field>
        {/snippet}
      </addForm.Field>

      <LoadingButton class="min-h-12 sm:mt-5" disabled={pending || isSubmitting.current} loading={isSubmitting.current} loadingLabel="Saving…" type="submit">
        <CalendarPlusIcon class="size-4" aria-hidden="true" />
        Add a date
      </LoadingButton>
    </form>
  </section>
{/if}

<div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>
{#if failure}
  <p class="text-sm text-destructive" role="alert">{failure.error}</p>
{/if}
{#if query.isRefetchError}
  <p class="text-sm text-destructive" role="alert">The calendar could not refresh. Reopen Holidays to check the school-day count.</p>
{/if}

<section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
  <header class="grid gap-1">
    <h2 {@attach rememberDatesHeading} class="text-xl leading-snug font-semibold" tabindex="-1">Dates in the term</h2>
    <p class="text-sm text-muted-foreground">{formatCount(confirmed.holidays.length, "holiday")}</p>
  </header>
  {#if confirmed.holidays.length === 0}
    {@render emptyState()}
  {:else}
    <DataTable caption="Holidays" captionHidden {columns} empty={emptyState} getRowId={(holiday) => holiday.id} {mobileCard} rows={confirmed.holidays} />
  {/if}
</section>

<UndoBar bind:open={undoOpen} message={undoState ? successText(undoState) : ""} onUndo={undoNow} />
