<script lang="ts">
  import { tick } from "svelte";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    FilterBar,
    LiveRegion,
    PageHeader,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";

  import { courseLabel, groupBySection } from "./helpers.ts";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  let adviserId = $state("");
  let reason = $state("");
  let selected = $state<string[]>([]);
  let assignForm = $state<HTMLFormElement | null>(null);
  let assignOpen = $state(false);

  const count = $derived(formatCount(data.courses.length, "section course"));
  const failed = $derived(form?.bulkResult?.failed ?? []);
  const succeededSections = $derived(
    form?.bulkResult ? groupBySection(data.courses, form.bulkResult.succeeded) : []
  );

  const announcement = $derived.by(() => {
    if (form?.announce) {
      return form.announce;
    }
    return `${formatCount(data.courses.length, "section course")} match.`;
  });

  const confirmAssign = async (value: string) => {
    reason = value;
    await tick();
    assignForm?.requestSubmit();
  };

  const columns = $derived<DataTableColumn<(typeof data.courses)[number]>[]>([
    { cell: courseCell, header: "Course", key: "courseCode", sortable: true, filterable: true },
    { cell: sectionCell, header: "Section", key: "sectionCode", sortable: true, filterable: true, filterLabel: (value) => value.toUpperCase() },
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
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]);
</script>

{#snippet courseCell(course: (typeof data.courses)[number])}
  <div class="min-w-0">
    <p class="text-sm font-semibold text-foreground">{course.courseCode}</p>
    <p class="truncate text-[13px] text-muted-foreground">{course.courseName}</p>
  </div>
{/snippet}

{#snippet sectionCell(course: (typeof data.courses)[number])}
  <span class="text-sm uppercase text-foreground">{course.sectionCode}</span>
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

{#snippet actionCell(course: (typeof data.courses)[number])}
  <Button
    href={`/admin/section-courses/${course.id}`}
    size="sm"
    variant="outline"
  >
    View
  </Button>
{/snippet}

{#snippet mobileCard(course: (typeof data.courses)[number])}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate font-semibold text-foreground">
          {course.courseCode} · {course.courseName}
        </p>
        <p class="text-sm uppercase text-muted-foreground">
          {course.sectionCode} · {course.termCode}
        </p>
      </div>
      <Button
        href={`/admin/section-courses/${course.id}`}
        size="sm"
        variant="outline"
      >
        View
      </Button>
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
      <Button href="/admin/section-courses/new">Add section course</Button>
    {/snippet}
  </EmptyState>
{/snippet}

<div class="space-y-6">
  <PageHeader
    description="Assign an adviser to one course or many courses."
    title="Section courses"
  >
    {#snippet actions()}
      <Button href="/admin/section-courses/new">Add section course</Button>
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  <FilterBar activeCount={data.search ? 1 : 0}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="course-search">Search</Label>
          <Input
            class="w-64"
            id="course-search"
            name="search"
            placeholder="Section, course, program, or term"
            type="search"
            value={data.search}
          />
        </div>
        <Button type="submit" variant="outline">Apply</Button>
        <Button href="/admin/section-courses" variant="ghost">
          Reset
        </Button>
      </form>
    {/snippet}
  </FilterBar>

  <Card>
    <CardHeader>
      <CardTitle class="text-base font-semibold">Assign an adviser</CardTitle>
    </CardHeader>
    <CardContent>
      <form
        bind:this={assignForm}
        class="flex flex-wrap items-end gap-3"
        id="bulk-assign"
        method="post"
        action="?/bulkAssign"
      >
        <div class="grid min-w-56 flex-1 gap-1.5">
          <Label for="adviserId">Adviser</Label>
          <NativeSelect
            bind:value={adviserId}
            class="w-full"
            id="adviserId"
            name="adviserId"
          >
            <option value="">Select an adviser</option>
            {#each data.advisers as adviser (adviser.id)}
              <option value={adviser.id}>{adviser.name}</option>
            {/each}
          </NativeSelect>
        </div>

        <input type="hidden" name="reason" bind:value={reason} />

        {#each selected as id (id)}
          <input type="hidden" name="ids" value={id} />
        {/each}

        <Button
          disabled={selected.length === 0 || adviserId === ""}
          onclick={() => (assignOpen = true)}
          type="button"
        >
          Assign adviser
        </Button>
      </form>
    </CardContent>
  </Card>

  {#if form?.message}
    <Banner
      description={form.message}
      title="Adviser assignment failed"
      tone="error"
    />
  {:else if form?.notice}
    <div class="grid gap-3">
      <Banner description={form.notice} tone={failed.length === 0 ? "success" : "warning"} />

      {#if succeededSections.length > 0 || failed.length > 0}
        <Card>
          <CardContent class="grid gap-3 pt-(--card-spacing) text-sm">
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

            {#if failed.length > 0}
              <ul class="grid list-disc gap-1 pl-5">
                {#each failed as item (item.id)}
                  <li>{courseLabel(data.courses, item.id)}: {item.message}</li>
                {/each}
              </ul>
            {/if}
          </CardContent>
        </Card>
      {/if}
    </div>
  {/if}

  <DataTable
    bind:selectedIds={selected}
    columns={columns}
    empty={emptyState}
    getRowId={(course) => course.id}
    mobileCard={mobileCard}
    rows={data.courses}
    selectable
  />

  {#if data.courses.length > 0}
    <p class="text-sm text-muted-foreground">
      {count}
      {#if selected.length > 0}
        · {formatCount(selected.length, "course")} selected
      {/if}
    </p>
  {/if}

  <ConfirmDialog
    bind:open={assignOpen}
    confirmLabel="Change adviser"
    description="The selected courses move to this adviser. The reason stays on the audit row."
    onConfirm={confirmAssign}
    reason="optional"
    reasonLabel="Reason"
    reasonPlaceholder="Why does the adviser change?"
    title="Change the adviser?"
  />
</div>
