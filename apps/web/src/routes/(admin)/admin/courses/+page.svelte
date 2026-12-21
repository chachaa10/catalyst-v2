<script lang="ts">
  import type { CourseRow } from "@catalyst-v2/core/academics";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { Schema } from "effect";
  import { SvelteMap } from "svelte/reactivity";
  import { onDestroy } from "svelte";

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

  import CourseHoursForm from "./course-hours-form.svelte";
  import { courseListOptions, saveCourseHours } from "./courses-query.js";
  import type { CourseFailure } from "./courses-query.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const client = useQueryClient();
  const options = $derived(courseListOptions(data.scope, data.courses));
  const query = createQuery(() => options);
  const courses = $derived(query.data ?? data.courses);

  let rowErrors = $state<Record<string, string>>({});
  let savedRows = $state<Record<string, boolean>>({});
  let pendingRows = $state<Record<string, boolean>>({});
  let status = $state("");
  const savedTimers = new SvelteMap<string, ReturnType<typeof setTimeout>>();

  onDestroy(() => {
    for (const timer of savedTimers.values()) {
      clearTimeout(timer);
    }
  });

  const isText = (value: unknown): value is string =>
    Schema.is(Schema.String)(value);

  const failure = $derived.by(() => {
    if (!(form && "error" in form && isText(form.error))) {
      return null;
    }

    const value: CourseFailure = { error: form.error };

    if ("errors" in form && form.errors !== undefined) {
      value.errors = form.errors;
    }

    if ("values" in form && form.values !== undefined) {
      value.values = form.values;
    }

    return value;
  });

  const initial = $derived(failure?.values?.id ? failure : null);

  const announcement = $derived(
    `${formatCount(courses.length, "course")} in the catalog.`
  );

  const isPending = (id: string) => pendingRows[id] === true;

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

  const onSave = async (values: { hours: string; id: string }) => {
    const row = courses.find((course) => course.id === values.id);
    rowErrors = { ...rowErrors, [values.id]: "" };
    savedRows = { ...savedRows, [values.id]: false };

    if (row && Number(values.hours) === row.defaultHours) {
      status = "OJT hours unchanged. No save was needed.";

      return;
    }

    status = "Saving OJT hours…";
    pendingRows = { ...pendingRows, [values.id]: true };
    const result = await saveCourseHours(client, options, values);
    pendingRows = { ...pendingRows, [values.id]: false };

    if (!result.ok) {
      const failureError = result.failure?.["error"];
      rowErrors = {
        ...rowErrors,
        [values.id]: isText(failureError)
          ? failureError
          : (result.error ?? "The hours were not saved. Try again."),
      };
      status = "";

      return;
    }

    if (result.data?.["unchanged"] === true) {
      status = "OJT hours unchanged. No save was needed.";

      return;
    }

    markSaved(values.id);
    status = "";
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
  <CourseHoursForm
    {course}
    disabled={!data.canUpdate || isPending(course.id)}
    error={rowErrors[course.id] ?? (initial?.values?.id === course.id ? initial.error ?? "" : "")}
    onSave={onSave}
    saved={savedRows[course.id] === true}
  />
{/snippet}

{#snippet placementCell(course: CourseRow)}
  <span class="text-sm text-muted-foreground tabular-nums">
    {course.livePlacementCount}
  </span>
{/snippet}

{#snippet actionCell(course: CourseRow)}
  {#if data.canUpdate}
    <LoadingButton
      disabled={isPending(course.id)}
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
    <CourseHoursForm
      {course}
      disabled={!data.canUpdate || isPending(course.id)}
      error={rowErrors[course.id] ?? (initial?.values?.id === course.id ? initial.error ?? "" : "")}
      mobile
      onSave={onSave}
      saved={savedRows[course.id] === true}
    />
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
  <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>

  <Banner
    description="A saved change applies to new placements. A live placement keeps the hours that it copied."
    tone="info"
  />

  <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
    <header class="grid gap-1">
      <h2 class="text-xl leading-snug font-semibold">Course hours by program</h2>
      <p class="text-sm text-muted-foreground">
        {formatCount(courses.length, "course")}
      </p>
    </header>

    {#if query.isRefetchError}
      <p class="text-sm text-destructive" role="alert">
        The course list could not refresh. Reopen Courses to check the hours.
      </p>
    {/if}

    <div>
      <DataTable
        {columns}
        empty={emptyState}
        getRowId={(course) => course.id}
        {mobileCard}
        rows={courses}
        caption="Course hours by program"
        captionHidden
      />
    </div>
  </section>
</div>
