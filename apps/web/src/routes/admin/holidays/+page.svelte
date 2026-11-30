<script lang="ts">
  import type { HolidayRow } from "@catalyst-v2/core/academics";
  import CalendarDaysIcon from "@lucide/svelte/icons/calendar-days";
  import CalendarOffIcon from "@lucide/svelte/icons/calendar-off";
  import CalendarPlusIcon from "@lucide/svelte/icons/calendar-plus";
  import CalendarRangeIcon from "@lucide/svelte/icons/calendar-range";
  import { addHolidaySchema } from "@catalyst-v2/core/academics/contract";
  import type { ActionResult, SubmitFunction } from "$app/forms";
  import { enhance as nativeEnhance } from "$app/forms";
  import { invalidateAll } from "$app/navigation";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    Banner,
    DataTable,
    DatePicker,
    EmptyState,
    LiveRegion,
    LoadingButton,
    PageHeader,
    SummaryCard,
    UndoBar,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";

  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
  import { feedback } from "#lib/feedback/register.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";
  import type { HolidayUndo } from "./undo.js";

  let { data }: PageProps = $props();

  const addEntry = feedback.addHoliday;
  const removeEntry = feedback.removeHoliday;

  let undoState = $state<HolidayUndo | null>(null);
  let undoOpen = $state(false);
  let failure = $state("");
  let undoAddForm = $state<HTMLFormElement | null>(null);
  let undoRemoveForm = $state<HTMLFormElement | null>(null);

  /** The register writes the undo as the button of the bar, so the bar drops it. */
  const barText = (text: string) => text.replace(/\s*\[Undo\]$/u, "");

  const dayFormatter = new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  });
  const weekdayFormatter = new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    weekday: "long",
  });

  const asDate = (value: Date | string) =>
    value instanceof Date ? value : new Date(value);

  const formatDay = (value: Date | string) => dayFormatter.format(asDate(value));

  const formatWeekday = (value: Date | string) =>
    weekdayFormatter.format(asDate(value));

  const outcomeOf = (result: ActionResult) => {
    if (result.type === "success" || result.type === "failure") {
      const payload = result.data as {
        error?: string | null;
        undo?: HolidayUndo | null;
      };
      return { error: payload.error ?? null, undo: payload.undo ?? null };
    }
    return { error: null, undo: null };
  };

  const showUndo = (next: HolidayUndo | null) => {
    undoState = next;
    undoOpen = next !== null;
  };

  const addSuper = untrack(() =>
    superForm(data.addForm, {
      onUpdate: async ({ result }) => {
        if (result.type !== "success") {
          showUndo(null);
          return;
        }
        showUndo(outcomeOf(result).undo);
        await reset();
        await invalidateAll();
      },
      validationMethod: "onblur",
      validators: zod4Client(addHolidaySchema),
    })
  );
  const {
    form: addData,
    enhance: addEnhance,
    message,
    errors,
    reset,
    submitting,
  } = addSuper;

  /** One handler for the row remove and the two undo forms. */
  const writeEnhance =
    (fallback: string): SubmitFunction =>
    () =>
    async ({ result, update }) => {
      const outcome = outcomeOf(result);
      await update();
      if (result.type === "success") {
        failure = "";
        showUndo(outcome.undo);
        await invalidateAll();
        return;
      }
      failure = outcome.error ?? fallback;
      showUndo(null);
    };

  const onRemove = writeEnhance(removeEntry.failure);
  const onRestore = writeEnhance(addEntry.failure);

  const announcement = $derived.by(() => {
    if (undoOpen && undoState) {
      return undoState.kind === "added" ? addEntry.announce : removeEntry.announce;
    }
    return `${formatCount(data.holidays.length, "holiday")} in the term.`;
  });

  const barMessage = $derived(
    undoState?.kind === "added"
      ? barText(addEntry.success)
      : barText(removeEntry.success)
  );

  /** The add failure sits next to the date field, not in a toast. */
  const addFailure = $derived(
    typeof $message === "string" && $message.length > 0
      ? withoutBracketHint($message)
      : ""
  );

  const undoNow = () => {
    if (!undoState) {
      return;
    }
    undoOpen = false;
    const form = undoState.kind === "added" ? undoAddForm : undoRemoveForm;
    form?.requestSubmit();
  };

  const columns = $derived<DataTableColumn<HolidayRow>[]>([
    { cell: dateCell, header: "Date", key: "date", sortable: true },
    { cell: weekdayCell, header: "Weekday", key: "weekday" },
    { cell: nameCell, header: "Name", key: "name", sortable: true },
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]);
</script>

<svelte:head>
  <title>Holidays · Catalyst</title>
</svelte:head>

{#snippet dateCell(holiday: HolidayRow)}
  <span class="text-sm font-medium text-foreground tabular-nums">
    {formatDay(holiday.date)}
  </span>
{/snippet}

{#snippet weekdayCell(holiday: HolidayRow)}
  <span class="text-sm text-muted-foreground">{formatWeekday(holiday.date)}</span>
{/snippet}

{#snippet nameCell(holiday: HolidayRow)}
  <span class="text-sm text-foreground">{holiday.name}</span>
{/snippet}

{#snippet actionCell(holiday: HolidayRow)}
  {#if data.canUpdate}
    <form action="?/remove" method="post" use:nativeEnhance={onRemove}>
      <input name="id" type="hidden" value={holiday.id} />
      <Button size="sm" type="submit" variant="ghost">Remove</Button>
    </form>
  {:else}
    <span class="text-[13px] text-muted-foreground">Read only</span>
  {/if}
{/snippet}

{#snippet mobileCard(holiday: HolidayRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="font-medium text-foreground">{formatDay(holiday.date)}</p>
        <p class="text-sm text-muted-foreground">{formatWeekday(holiday.date)}</p>
      </div>
      {#if data.canUpdate}
        <form action="?/remove" method="post" use:nativeEnhance={onRemove}>
          <input name="id" type="hidden" value={holiday.id} />
          <Button size="sm" type="submit" variant="ghost">Remove</Button>
        </form>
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

{#snippet noTerm()}
  <EmptyState
    description="A holiday sits inside a term. Set one term active, then add the dates."
    title="No active term"
  >
    {#snippet action()}
      <Button href="/admin/terms">Open the terms</Button>
    {/snippet}
  </EmptyState>
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Add the school days off in the active term. A date leaves the school-day count."
    title="Holidays"
  >
    {#snippet actions()}
      <Button href="/admin/terms" variant="outline">Back to terms</Button>
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  <ActionFeedback
    notice={failure ? { text: failure, tone: "error" } : null}
  />

  {#if !data.term}
    {@render noTerm()}
  {:else}
    <div class="grid gap-3 sm:grid-cols-3">
      <SummaryCard
        hint={data.term.name}
        icon={CalendarRangeIcon}
        label="Active term"
        value={data.term.code.toUpperCase()}
      />
      <SummaryCard
        hint="In the active term."
        icon={CalendarOffIcon}
        label="Holidays"
        value={data.holidays.length}
      />
      <SummaryCard
        hint="Weekdays that stay outside the weekend, the holidays, and the term breaks."
        icon={CalendarDaysIcon}
        label="School days"
        value={data.schoolDays}
      />
    </div>

    {#if data.canUpdate}
      <section class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Add a date</h2>
          <p class="max-w-prose leading-relaxed text-muted-foreground">
            The date sits inside the active term, and one date holds one
            holiday.
          </p>
        </header>

        <div>
          <form action="?/add" class="grid w-full gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-end sm:p-5" method="post" novalidate use:addEnhance>
            <input
              name="termId"
              type="hidden"
              bind:value={$addData.termId}
            />

            <div class="grid gap-4 sm:contents">
              <Field.Field
                data-invalid={$errors.date || addFailure ? true : undefined}
              >
                <Field.Label for="holiday-date">Date *</Field.Label>
                <DatePicker
                  bind:value={$addData.date}
                  class="h-12 w-full"
                  id="holiday-date"
                  invalid={Boolean($errors.date) || Boolean(addFailure)}
                  max={data.maxDate}
                  min={data.minDate}
                  name="date"
                />
                <Field.Error errors={fieldErrors($errors.date)} />
                {#if addFailure}
                  <Field.Error id="holiday-date-error">{addFailure}</Field.Error>
                {/if}
              </Field.Field>

              <Field.Field data-invalid={$errors.name ? true : undefined}>
                <Field.Label for="holiday-name">Name *</Field.Label>
                <Input
                  aria-invalid={$errors.name ? true : undefined}
                  autocomplete="off"
                  bind:value={$addData.name}
                  class="h-12"
                  id="holiday-name"
                  name="name"
                  placeholder="Founding anniversary"
                />
                <Field.Error errors={fieldErrors($errors.name)} />
              </Field.Field>
            </div>

            <LoadingButton
              class="min-h-12"
              disabled={$submitting}
              loading={$submitting}
              loadingLabel="Adding the date"
              type="submit"
            >
              <CalendarPlusIcon class="size-4" aria-hidden="true" />
              Add a date
            </LoadingButton>
          </form>

          <form
            action="?/undoAdd"
            bind:this={undoAddForm}
            class="hidden"
            method="post"
            use:nativeEnhance={onRemove}
          >
            <input name="id" type="hidden" value={undoState?.id ?? ""} />
          </form>

          <form
            action="?/undoRemove"
            bind:this={undoRemoveForm}
            class="hidden"
            method="post"
            use:nativeEnhance={onRestore}
          >
            <input name="date" type="hidden" value={undoState?.date ?? ""} />
            <input name="name" type="hidden" value={undoState?.name ?? ""} />
            <input name="termId" type="hidden" value={undoState?.termId ?? ""} />
          </form>
        </div>
      </section>
    {/if}

    <section class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
      <header class="grid gap-1">
        <h2 class="text-xl leading-snug font-semibold">Dates in the term</h2>
        <p class="text-sm text-muted-foreground">
          {formatCount(data.holidays.length, "holiday")}
        </p>
      </header>

      <div>
        {#if data.holidays.length === 0}
          {@render emptyState()}
        {:else}
          <DataTable
            caption="Holidays"
            captionHidden
            {columns}
            empty={emptyState}
            getRowId={(holiday) => holiday.id}
            {mobileCard}
            rows={data.holidays}
          />
        {/if}
      </div>
    </section>
  {/if}
</div>

<UndoBar bind:open={undoOpen} message={barMessage} onUndo={undoNow} />
