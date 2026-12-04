<script lang="ts">
  import type { SectionCourseListRow } from "@catalyst-v2/core/academics";
  import { bulkAssignDraftSchema } from "./draft-schemas.js";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { tick } from "svelte";
  import { z } from "zod";

  import { formatCount, matchCount } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    LiveRegion,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";

  import { courseLabel, groupBySection } from "./helpers.js";
  import {
    bulkAssignAdvisers,
    sectionCourseListOptions,
  } from "./section-courses-query.js";
  import type { BulkOutcome } from "./section-courses-query.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const client = useQueryClient();
  const scope = $derived({ ...data.scope, search: data.search });
  const options = $derived(sectionCourseListOptions(scope, data.courses));
  const query = createQuery(() => options);
  const courses = $derived(query.data ?? data.courses);

  let page = $state(1);
  let pageSize = $state(20);
  let selected = $state<string[]>([]);
  let assignOpen = $state(false);
  let status = $state("");
  let assignError = $state("");
  let formElement: HTMLFormElement | undefined;

  const isString = (value: unknown): value is string =>
    typeof value === "string";

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const isStringArrayRecord = (
    value: unknown
  ): value is Record<string, string[]> =>
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every(
      (entry) =>
        Array.isArray(entry) &&
        entry.every(isString)
    );

  const messageTextSchema = z.string();
  const messageObjectSchema = z.looseObject({ message: z.string() });

  const validationMessages: (errors: readonly unknown[]) => string[] = (
    errors
  ) =>
    errors.flatMap((entry) => {
      const text = messageTextSchema.safeParse(entry);

      if (text.success) {
        return [text.data];
      }

      const structured = messageObjectSchema.safeParse(entry);

      return structured.success ? [structured.data.message] : [];
    });

  const isBulkOutcome = (value: unknown): value is BulkOutcome =>
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    (value.status === "changed" || value.status === "unchanged");

  const failure = $derived.by(() => {
    if (!form || !("error" in form) || !isString(form.error)) {
      return null;
    }

    return {
      error: form.error,
      errors:
        "errors" in form && isStringArrayRecord(form.errors)
          ? form.errors
          : undefined,
    };
  });

  const outcome = $derived(
    form && "outcome" in form && isBulkOutcome(form.outcome)
      ? form.outcome
      : null
  );

  const notice = $derived(form && "notice" in form ? form.notice : null);

  const failed = $derived(outcome?.failed ?? []);

  const succeededSections = $derived(
    outcome?.succeeded ? groupBySection(courses, outcome.succeeded) : []
  );

  const succeededCount = $derived(outcome?.succeeded?.length ?? 0);
  const hasResult = $derived(outcome !== null && outcome !== undefined);

  const partialText = $derived.by(() => {
    if (!hasResult || failed.length === 0) {
      return "";
    }

    if (succeededCount === 0) {
      return `No course changed. ${formatCount(failed.length, "course")} did not change.`;
    }

    return `The adviser changed on ${formatCount(succeededCount, "course")}. ${formatCount(failed.length, "course")} did not change.`;
  });

  const announcement = $derived(
    data.search === "" ? "" : matchCount(courses.length, "section course")
  );

  const assignForm = createForm(() => ({
    defaultValues: { adviserId: "", ids: selected, reason: "" },
    onSubmit: async ({ value }) => {
      if (selected.length === 0) {
        return;
      }

      status = "Assigning adviser…";
      assignError = "";

      const adviserName =
        data.advisers.find((adviser) => adviser.id === value.adviserId)?.name ?? "";

      const result = await bulkAssignAdvisers(
        client,
        options,
        { ...value, ids: selected },
        adviserName
      );

      if (!result.ok) {
        status = "";
        const failedMessage = result.failure?.["error"];
        assignError =
          (isString(failedMessage) ? failedMessage : undefined) ??
          result.error ??
          "The adviser was not changed. [Retry]";

        return;
      }

      const confirmed: unknown = result.data?.["outcome"];
      status =
        isBulkOutcome(confirmed) && confirmed.status === "unchanged"
          ? "Adviser unchanged. No courses changed."
          : "";
      selected = [];
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
    validators: {
      onBlur: bulkAssignDraftSchema,
      onSubmit: bulkAssignDraftSchema,
    },
  }));

  const isAssigning = assignForm.useSelector((state) => state.isSubmitting);
  const assignValues = assignForm.useSelector((state) => state.values);

  const adviserName = $derived(
    data.advisers.find((adviser) => adviser.id === assignValues.current.adviserId)?.name ??
      "the selected adviser"
  );

  const columns = $derived<DataTableColumn<SectionCourseListRow>[]>([
    { cell: sectionCell, header: "Section", key: "sectionCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
    { cell: courseCell, header: "Course", key: "courseCode", sortable: true, filterable: true },
    { cell: programCell, header: "Program", key: "programCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
    { cell: termCell, header: "Term", key: "termCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
    { cell: adviserCell, header: "Adviser", key: "adviserName", sortable: true, filterable: true },
    { align: "right", cell: studentCell, header: "Students", key: "studentCount", sortable: true },
  ]);
</script>

<svelte:head>
  <title>Section courses · Catalyst</title>
</svelte:head>

{#snippet courseCell(course: SectionCourseListRow)}
  <div class="min-w-0">
    <p class="text-sm font-semibold text-foreground">{course.courseCode}</p>
    <p class="wrap-break-word text-[13px] text-muted-foreground">{course.courseName}</p>
  </div>
{/snippet}

{#snippet sectionCell(course: SectionCourseListRow)}
  <a class="text-sm text-foreground uppercase underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" href={`/admin/section-courses/${course.id}`}>
    {course.sectionCode}
  </a>
{/snippet}

{#snippet programCell(course: SectionCourseListRow)}
  <span class="text-sm text-muted-foreground">{course.programCode.toUpperCase()}</span>
{/snippet}

{#snippet termCell(course: SectionCourseListRow)}
  <span class="text-sm uppercase text-muted-foreground">{course.termCode}</span>
{/snippet}

{#snippet adviserCell(course: SectionCourseListRow)}
  <span class="text-sm text-muted-foreground">{course.adviserName}</span>
{/snippet}

{#snippet studentCell(course: SectionCourseListRow)}
  <span class="text-sm text-muted-foreground tabular-nums">{course.studentCount}</span>
{/snippet}

{#snippet mobileCard(course: SectionCourseListRow)}
  <div class="grid gap-2">
    <a class="wrap-break-word font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" href={`/admin/section-courses/${course.id}`}>
      {course.sectionCode} · {course.courseCode}
    </a>
    <p class="text-sm text-muted-foreground">{course.courseName} · {course.termCode}</p>
    <p class="text-xs text-muted-foreground">Adviser · {course.adviserName}</p>
    <p class="text-xs text-muted-foreground">{formatCount(course.studentCount, "student")}</p>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState description={data.search ? "No section course matches this search. Reset the filter to see all courses." : "Add the first course to a section."} title="No section courses found">
    {#snippet action()}
      <Button href="/admin/section-courses/new"><PlusIcon class="size-4" aria-hidden="true" /> Add section course</Button>
    {/snippet}
  </EmptyState>
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader description="Assign an adviser to one course or many courses." title="Section courses">
    {#snippet actions()}
      <Button href="/admin/section-courses/new"><PlusIcon class="size-4" aria-hidden="true" /> Add section course</Button>
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  <FilterBar activeCount={data.search ? 1 : 0}>
    {#snippet children()}
      <form aria-label="Filter section courses" class="grid w-full min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" method="get" novalidate>
        <div class="grid min-w-0 gap-1.5">
          <Label for="course-search">Search</Label>
          <Input class="h-12 w-full text-base" id="course-search" name="search" placeholder="Section, course, program, or term" type="search" value={data.search} />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Button class="h-12" type="submit" variant="outline">Apply filters</Button>
          {#if data.search}<Button class="h-12" href="/admin/section-courses" variant="ghost">Reset</Button>{/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <ActionFeedback notice={failed.length === 0 ? notice : null} />
  <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>

  {#if failure}
    <Banner description={withoutBracketHint(String(failure.error ?? ""))} title="Assignment failed" tone="error" />
  {/if}
  {#if assignError}
    <Banner description={assignError} title="Assignment failed" tone="error" />
  {/if}

  {#if failed.length > 0}
    <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <Banner description={partialText} tone="warning" />
      <div class="grid gap-3 text-sm">
        {#if succeededSections.length > 0}
          <ul class="grid gap-1">
            {#each succeededSections as section (section.sectionCode)}
              <li><span class="font-semibold uppercase">{section.sectionCode}</span> · {section.courseCodes.join(", ")}</li>
            {/each}
          </ul>
        {/if}
        <ul class="grid list-disc gap-1 pl-5">
          {#each failed as item (item.id)}
            <li>{courseLabel(courses, item.id)}: {item.message}</li>
          {/each}
        </ul>
      </div>
    </section>
  {/if}

  {#if query.isRefetchError}
    <p class="text-sm text-destructive" role="alert">The section courses could not refresh. Reopen the list.</p>
  {/if}

  <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
    <h2 class="text-lg font-semibold tracking-tight">All section courses</h2>
    <p class="text-sm text-muted-foreground tabular-nums">
      {formatCount(courses.length, "section course")}
      {#if selected.length > 0}· {formatCount(selected.length, "course")} selected{/if}
    </p>
  </div>

  {#snippet bulkActions(ids: string[])}
    <form
      bind:this={formElement}
      class="grid gap-2 rounded-xl border border-border bg-card p-3 text-card-foreground sm:flex sm:flex-wrap sm:items-end"
      method="post"
      action="?/bulkAssign"
      novalidate
      {@attach rememberForm}
      onsubmit={(event) => {
        event.preventDefault();
        if (!isAssigning.current && selected.length > 0) {
          void assignForm.handleSubmit();
        }
      }}
    >
      <assignForm.Field name="adviserId">
        {#snippet children(field)}
          {@const errors = failure?.errors?.adviserId ?? validationMessages(field.state.meta.errors)}
          <div class="grid gap-1">
            <Label for="bulk-adviser" class="text-xs">Adviser</Label>
            <NativeSelect
              aria-describedby={errors.length ? "bulk-adviser-error" : undefined}
              aria-invalid={errors.length ? true : undefined}
              class="w-full sm:w-56"
              id="bulk-adviser"
              name={field.name}
              onblur={field.handleBlur}
              onchange={(event) => field.handleChange(event.currentTarget.value)}
              value={field.state.value}
            >
              <option value="">Select an adviser</option>
              {#each data.advisers as adviser (adviser.id)}
                <option value={adviser.id}>{adviser.name}</option>
              {/each}
            </NativeSelect>
            {#if errors.length}
              <Field.Error errors={errors.map((message) => ({ message }))} id="bulk-adviser-error" />
            {/if}
          </div>
        {/snippet}
      </assignForm.Field>

      <assignForm.Field name="reason">
        {#snippet children(field)}
          <div class="grid gap-1">
            <Label for="bulk-reason" class="text-xs">Reason</Label>
            <Textarea
              class="min-h-9 w-full sm:w-64"
              id="bulk-reason"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              placeholder="Why does the adviser change?"
              value={field.state.value}
            />
          </div>
        {/snippet}
      </assignForm.Field>

      {#each ids as id (id)}
        <input name="ids" type="hidden" value={id} />
      {/each}

      <LoadingButton
        class="min-h-9"
        disabled={ids.length === 0 || assignValues.current.adviserId === "" || isAssigning.current}
        loading={isAssigning.current}
        loadingLabel="Assigning"
        onclick={() => (assignOpen = true)}
        size="sm"
        type="button"
      >
        Assign adviser
      </LoadingButton>
    </form>
  {/snippet}

  <DataTable
    caption="Section courses"
    captionHidden
    bind:selectedIds={selected}
    {bulkActions}
    columns={columns}
    empty={emptyState}
    getRowId={(course) => course.id}
    mobileCard={mobileCard}
    rows={courses}
    selectable
    {page}
    {pageSize}
  />

  {#if courses.length > pageSize}
    <DataTablePagination bind:page bind:pageSize total={courses.length} pageSizes={[10, 20, 50]} />
  {/if}

  <ConfirmDialog
    bind:open={assignOpen}
    confirmLabel="Assign adviser"
    description={`The selected courses move to ${adviserName}. The reason stays on the audit row.`}
    onConfirm={() => {
      void assignForm.handleSubmit();
      return { ok: true };
    }}
    title={`Assign ${formatCount(selected.length, "course")} to ${adviserName}?`}
  />
</div>
