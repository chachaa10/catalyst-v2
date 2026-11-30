<script lang="ts">
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { invalidateAll } from "$app/navigation";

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
  import type { SubmitFunction } from "$app/forms";
  import { enhance } from "$app/forms";
  import { Button } from "#lib/components/ui/button/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";

  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";

  import { courseLabel, groupBySection } from "./helpers.ts";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  let adviserId = $state("");
  let reason = $state("");
  let page = $state(1);
  let pageSize = $state(20);
  let selected = $state<string[]>([]);
  let assignForm = $state<HTMLFormElement | null>(null);
  let assignOpen = $state(false);
  let assigning = $state(false);

  const count = $derived(formatCount(data.courses.length, "section course"));
  const failed = $derived(form?.bulkResult?.failed ?? []);
  const succeededSections = $derived(
    form?.bulkResult ? groupBySection(data.courses, form.bulkResult.succeeded) : []
  );
  const succeededCount = $derived(form?.bulkResult?.succeeded.length ?? 0);
  const hasResult = $derived(
    form?.bulkResult !== null && form?.bulkResult !== undefined
  );
  const adviserName = $derived(
    data.advisers.find((adviser) => adviser.id === adviserId)?.name ??
      "the selected adviser"
  );

  const assignFailure = $derived(
    !hasResult && typeof form?.message === "string"
      ? withoutBracketHint(form.message)
      : ""
  );

  const partialText = $derived.by(() => {
    if (!hasResult || failed.length === 0) {
      return "";
    }
    if (succeededCount === 0) {
      return `No course changed. ${formatCount(failed.length, "course")} did not change.`;
    }
    return `The adviser changed on ${formatCount(succeededCount, "course")}. ${formatCount(failed.length, "course")} did not change.`;
  });

  // A first load is not news. Announce the count only after a search narrows it.
  const announcement = $derived(
    data.search === "" ? "" : matchCount(data.courses.length, "section course")
  );

  const assignEnhance: SubmitFunction = () => {
    assigning = true;
    return async ({ result, update }) => {
      await update();
      if (result.type === "success") {
        await invalidateAll();
      }
      assigning = false;
    };
  };

  const confirmAssign = () => {
    if (!assignForm) {
      return { error: "The form is not ready. Try again.", ok: false };
    }
    assignForm.requestSubmit();
  };

  const columns = $derived<DataTableColumn<(typeof data.courses)[number]>[]>([
    { cell: sectionCell, header: "Section", key: "sectionCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
    { cell: courseCell, header: "Course", key: "courseCode", sortable: true, filterable: true },
    { cell: programCell, header: "Program", key: "programCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
    { cell: termCell, header: "Term", key: "termCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
    { cell: adviserCell, header: "Adviser", key: "adviserName", sortable: true, filterable: true },
    {
      align: "right",
      cell: studentCell,
      header: "Students",
      key: "studentCount",
      sortable: true,
    },
  ]);
</script>

<svelte:head>
  <title>Section courses · Catalyst</title>
</svelte:head>

{#snippet courseCell(course: (typeof data.courses)[number])}
  <div class="min-w-0">
    <p class="text-sm font-semibold text-foreground">{course.courseCode}</p>
    <p class="wrap-break-word text-[13px] text-muted-foreground">{course.courseName}</p>
  </div>
{/snippet}

{#snippet sectionCell(course: (typeof data.courses)[number])}
  <a
    class="text-sm text-foreground uppercase underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    href={`/admin/section-courses/${course.id}`}
  >
    {course.sectionCode}
  </a>
{/snippet}

{#snippet programCell(course: (typeof data.courses)[number])}
  <span class="text-sm text-muted-foreground">
    {course.programCode.toUpperCase()}
  </span>
{/snippet}

{#snippet termCell(course: (typeof data.courses)[number])}
  <span class="text-sm uppercase text-muted-foreground">{course.termCode}</span>
{/snippet}

{#snippet adviserCell(course: (typeof data.courses)[number])}
  <span class="text-sm text-muted-foreground">{course.adviserName}</span>
{/snippet}

{#snippet studentCell(course: (typeof data.courses)[number])}
  <span class="text-sm text-muted-foreground tabular-nums">
    {course.studentCount}
  </span>
{/snippet}

{#snippet mobileCard(course: (typeof data.courses)[number])}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <a
          class="wrap-break-word font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          href={`/admin/section-courses/${course.id}`}
        >
          {course.sectionCode} · {course.courseCode}
        </a>
        <p class="text-sm text-muted-foreground">
          {course.courseName} · {course.termCode}
        </p>
      </div>
    </div>
    <p class="text-xs text-muted-foreground">Adviser · {course.adviserName}</p>
    <p class="text-xs text-muted-foreground">
      {formatCount(course.studentCount, "student")}
    </p>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={data.search
      ? "No section course matches this search. Reset the filter to see all courses."
      : "Add the first course to a section."}
    title="No section courses found"
  >
    {#snippet action()}
      <Button href="/admin/section-courses/new">
        <PlusIcon class="size-4" aria-hidden="true" />
        Add section course
      </Button>
    {/snippet}
  </EmptyState>
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Assign an adviser to one course or many courses."
    title="Section courses"
  >
    {#snippet actions()}
      <Button href="/admin/section-courses/new">
        <PlusIcon class="size-4" aria-hidden="true" />
        Add section course
      </Button>
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  <FilterBar activeCount={data.search ? 1 : 0}>
    {#snippet children()}
      <form aria-label="Filter section courses" class="grid w-full min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" method="get" novalidate>
        <div class="grid min-w-0 gap-1.5">
          <Label for="course-search">Search</Label>
          <Input
            class="h-12 w-full text-base"
            id="course-search"
            name="search"
            placeholder="Section, course, program, or term"
            type="search"
            value={data.search}
          />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Button class="h-12" type="submit" variant="outline">Apply filters</Button>
          {#if data.search}
            <Button class="h-12" href="/admin/section-courses" variant="ghost">Reset</Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <ActionFeedback notice={failed.length === 0 ? form?.notice : null} />

  {#if assignFailure}
    <Banner description={assignFailure} title="Assignment failed" tone="error" />
  {/if}

  {#if failed.length > 0}
    <section class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
      <Banner description={partialText} tone="warning" />

      <div class="grid gap-3 text-sm">
        {#if succeededSections.length > 0}
          <ul class="grid gap-1">
            {#each succeededSections as section (section.sectionCode)}
              <li>
                <span class="font-semibold uppercase">{section.sectionCode}</span>
                · {section.courseCodes.join(", ")}
              </li>
            {/each}
          </ul>
        {/if}

        <ul class="grid list-disc gap-1 pl-5">
          {#each failed as item (item.id)}
            <li>{courseLabel(data.courses, item.id)}: {item.message}</li>
          {/each}
        </ul>
      </div>
    </section>
  {/if}

  <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
    <h2 class="text-lg font-semibold tracking-tight">All section courses</h2>
    <p class="text-sm text-muted-foreground tabular-nums">
      {count}
      {#if selected.length > 0}
        · {formatCount(selected.length, "course")} selected
      {/if}
    </p>
  </div>

  {#snippet bulkActions(ids: string[])}
    <form
      bind:this={assignForm}
      class="flex flex-wrap items-end gap-2"
      method="post"
      action="?/bulkAssign"
      use:enhance={assignEnhance}
    >
      <div class="grid gap-1">
        <Label for="bulk-adviser" class="text-xs">Adviser</Label>
        <NativeSelect
          bind:value={adviserId}
          class="w-full sm:w-56"
          id="bulk-adviser"
          name="adviserId"
        >
          <option value="">Select an adviser</option>
          {#each data.advisers as adviser (adviser.id)}
            <option value={adviser.id}>{adviser.name}</option>
          {/each}
        </NativeSelect>
      </div>

      <div class="grid gap-1">
        <Label for="bulk-reason" class="text-xs">Reason</Label>
        <Textarea
          bind:value={reason}
          class="min-h-9 w-full sm:w-64"
          id="bulk-reason"
          name="reason"
          placeholder="Why does the adviser change?"
        />
      </div>

      {#each ids as id (id)}
        <input type="hidden" name="ids" value={id} />
      {/each}

      <LoadingButton
        class="min-h-9"
        disabled={ids.length === 0 || adviserId === "" || assigning}
        loading={assigning}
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
    rows={data.courses}
    selectable
    {page}
    {pageSize}
  />

  {#if data.courses.length > pageSize}
    <DataTablePagination
      bind:page
      bind:pageSize
      total={data.courses.length}
      pageSizes={[10, 20, 50]}
    />
  {/if}

  <ConfirmDialog
    bind:open={assignOpen}
    confirmLabel="Assign adviser"
    description={`The selected courses move to ${adviserName}. The reason stays on the audit row.`}
    onConfirm={confirmAssign}
    title={`Assign ${formatCount(selected.length, "course")} to ${adviserName}?`}
  />
</div>
