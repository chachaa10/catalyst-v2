<script lang="ts">
  import type { CourseRow } from "@catalyst-v2/core/academics";
  import type { SubmitFunction } from "$app/forms";
  import { enhance } from "$app/forms";
  import { invalidateAll } from "$app/navigation";
  import { onDestroy, untrack } from "svelte";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    Banner,
    DataTable,
    EmptyState,
    LiveRegion,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  /**
   * The hours that the admin typed, one draft for each row. One visible form
   * per row sends the draft of that row.
   */
  let drafts = $state<Record<string, string>>(
    untrack(() =>
      Object.fromEntries(
        data.courses.map((course) => [course.id, String(course.defaultHours)])
      )
    )
  );
  let pendingRows = $state<Record<string, boolean>>({});
  let rowErrors = $state<Record<string, string>>({});
  let savedRows = $state<Record<string, boolean>>({});
  const savedTimers = new Map<string, ReturnType<typeof setTimeout>>();

  onDestroy(() => {
    for (const timer of savedTimers.values()) {
      clearTimeout(timer);
    }
  });

  const announcement = $derived(
    `${formatCount(data.courses.length, "course")} in the catalog.`
  );

  const isPending = (id: string) => pendingRows[id] === true;

  /** A value that equals the saved hours needs no save. */
  const changed = (course: CourseRow) => {
    const raw = (drafts[course.id] ?? "").trim();
    const next = raw === "" ? Number.NaN : Number(raw);
    return next !== course.defaultHours;
  };

  /** The field sentence, the action sentence, or a plain fallback. */
  const failureText = (payload: unknown) => {
    const form = (
      payload as
        | { form?: { errors?: { hours?: unknown }; message?: unknown } }
        | null
    )?.form;
    const field = form?.errors?.hours;
    if (
      Array.isArray(field) &&
      typeof field[0] === "string" &&
      field[0].length > 0
    ) {
      return field[0];
    }
    if (typeof form?.message === "string" && form.message.length > 0) {
      return withoutBracketHint(form.message);
    }
    return "The hours were not saved. Try again.";
  };

  const markSaved = (id: string) => {
    const running = savedTimers.get(id);
    if (running) {
      clearTimeout(running);
    }
    savedRows = { ...savedRows, [id]: true };
    savedTimers.set(
      id,
      setTimeout(() => {
        savedRows = { ...savedRows, [id]: false };
        savedTimers.delete(id);
      }, 3000)
    );
  };

  /** An edit makes an earlier "Saved" mark stale. */
  const clearSaved = (id: string) => {
    savedRows = { ...savedRows, [id]: false };
  };

  /** One write handler for every row. The form names the row. */
  const saveEnhance: SubmitFunction = ({ cancel, formData }) => {
    const id = String(formData.get("id") ?? "");
    if (id === "" || isPending(id)) {
      cancel();
      return;
    }
    const hours = Number(formData.get("hours"));
    pendingRows = { ...pendingRows, [id]: true };
    rowErrors = { ...rowErrors, [id]: "" };
    savedRows = { ...savedRows, [id]: false };

    return async ({ result }) => {
      pendingRows = { ...pendingRows, [id]: false };
      if (result.type === "failure") {
        rowErrors = { ...rowErrors, [id]: failureText(result.data) };
        return;
      }
      if (result.type !== "success") {
        rowErrors = {
          ...rowErrors,
          [id]: "The hours were not saved. Try again.",
        };
        return;
      }
      drafts = { ...drafts, [id]: String(hours) };
      markSaved(id);
      await invalidateAll();
    };
  };

  const columns = $derived<DataTableColumn<CourseRow>[]>([
    { cell: programCell, header: "Program", key: "programCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
    { cell: codeCell, header: "Code", key: "code", sortable: true },
    { cell: nameCell, header: "Name", key: "name", sortable: true },
    { cell: hoursCell, header: "Default hours", key: "defaultHours", sortable: true },
    {
      align: "right",
      cell: placementCell,
      header: "Live placements",
      key: "livePlacementCount",
      sortable: true,
    },
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]);
</script>

<svelte:head>
  <title>Courses · Catalyst</title>
</svelte:head>

{#snippet programCell(course: CourseRow)}
  <div class="min-w-0">
    <p class="text-sm font-semibold uppercase text-foreground">
      {course.programCode}
    </p>
    <p class="wrap-break-word text-[13px] text-muted-foreground">
      {course.programName}
    </p>
  </div>
{/snippet}

{#snippet codeCell(course: CourseRow)}
  <span class="text-sm font-medium text-foreground">{course.code}</span>
{/snippet}

{#snippet nameCell(course: CourseRow)}
  <span class="text-sm text-foreground">{course.name}</span>
{/snippet}

{#snippet hoursCell(course: CourseRow)}
  <form
    action="?/saveHours"
    class="grid gap-1.5"
    id={`hours-form-${course.id}`}
    method="post"
    use:enhance={saveEnhance}
  >
    <input name="id" type="hidden" value={course.id} />
    <div class="flex flex-wrap items-center gap-2">
      <Input
        aria-describedby={rowErrors[course.id] ? `hours-error-${course.id}` : undefined}
        aria-invalid={rowErrors[course.id] ? "true" : undefined}
        aria-label={`Default hours for ${course.code}`}
        class="w-28"
        disabled={!data.canUpdate || isPending(course.id)}
        max={1000}
        min={1}
        name="hours"
        oninput={() => clearSaved(course.id)}
        required
        step={1}
        type="number"
        bind:value={drafts[course.id]}
      />
      {#if savedRows[course.id]}
        <span class="text-[13px] font-medium text-success-ink" role="status">
          Saved
        </span>
      {/if}
    </div>
    {#if rowErrors[course.id]}
      <p
        class="text-sm font-medium text-danger-ink"
        id={`hours-error-${course.id}`}
        role="alert"
      >
        {rowErrors[course.id]}
      </p>
    {/if}
  </form>
{/snippet}

{#snippet placementCell(course: CourseRow)}
  <span class="text-sm text-muted-foreground tabular-nums">
    {course.livePlacementCount}
  </span>
{/snippet}

{#snippet actionCell(course: CourseRow)}
  {#if data.canUpdate}
    <LoadingButton
      disabled={!changed(course) || isPending(course.id)}
      form={`hours-form-${course.id}`}
      loading={isPending(course.id)}
      loadingLabel="Saving"
      size="sm"
      type="submit"
      variant="outline"
    >
      Save
    </LoadingButton>
  {:else}
    <span class="text-[13px] text-muted-foreground">Read only</span>
  {/if}
{/snippet}

{#snippet mobileCard(course: CourseRow)}
  <div class="grid gap-3">
    <div class="min-w-0">
      <p class="font-semibold text-foreground">{course.code}</p>
      <p class="text-sm text-muted-foreground">{course.name}</p>
      <p class="text-[13px] uppercase text-muted-foreground">
        {course.programCode}
      </p>
    </div>
    <form
      action="?/saveHours"
      class="grid gap-2"
      method="post"
      use:enhance={saveEnhance}
    >
      <input name="id" type="hidden" value={course.id} />
      <div class="flex items-end justify-between gap-3">
        <div class="grid gap-1.5">
          <label
            class="text-[13px] font-semibold text-foreground"
            for={`hours-${course.id}`}
          >
            Default hours
          </label>
          <div class="flex flex-wrap items-center gap-2">
            <Input
              aria-describedby={rowErrors[course.id]
                ? `hours-error-mobile-${course.id}`
                : undefined}
              aria-invalid={rowErrors[course.id] ? "true" : undefined}
              class="w-28"
              disabled={!data.canUpdate || isPending(course.id)}
              id={`hours-${course.id}`}
              max={1000}
              min={1}
              name="hours"
              oninput={() => clearSaved(course.id)}
              required
              step={1}
              type="number"
              bind:value={drafts[course.id]}
            />
            {#if savedRows[course.id]}
              <span class="text-[13px] font-medium text-success-ink" role="status">
                Saved
              </span>
            {/if}
          </div>
        </div>
        {#if data.canUpdate}
          <LoadingButton
            disabled={!changed(course) || isPending(course.id)}
            loading={isPending(course.id)}
            loadingLabel="Saving"
            size="sm"
            type="submit"
            variant="outline"
          >
            Save
          </LoadingButton>
        {/if}
      </div>
      {#if rowErrors[course.id]}
        <p
          class="text-sm font-medium text-danger-ink"
          id={`hours-error-mobile-${course.id}`}
          role="alert"
        >
          {rowErrors[course.id]}
        </p>
      {/if}
    </form>
    <p class="text-[13px] text-muted-foreground">
      {formatCount(course.livePlacementCount, "live placement")}
    </p>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description="The catalog holds the OJT course of each program. Seed the programs first."
    title="No courses yet"
  />
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Set the default OJT hours for one program. The program and the course stay fixed."
    title="Courses"
  />

  <LiveRegion message={announcement} />

  <Banner
    description="A saved change applies to new placements. A live placement keeps the hours that it copied."
    tone="info"
  />

  <section class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
    <header class="grid gap-1">
      <h2 class="text-xl leading-snug font-semibold">Course hours by program</h2>
      <p class="text-sm text-muted-foreground">
        {formatCount(data.courses.length, "course")}
      </p>
    </header>

    <div>
      <DataTable
        {columns}
        empty={emptyState}
        getRowId={(course) => course.id}
        {mobileCard}
        rows={data.courses}
        caption="Course hours by program"
        captionHidden
      />
    </div>
  </section>
</div>
