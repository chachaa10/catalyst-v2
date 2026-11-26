<script lang="ts">
  import type { CourseRow } from "@catalyst-v2/core/academics";
  import { invalidateAll } from "$app/navigation";
  import { tick, untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    LiveRegion,
    PageHeader,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { feedback } from "#lib/feedback/register.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";
  import { courseHoursSchema } from "./schema.js";

  let { data }: PageProps = $props();

  const entry = feedback.saveOjtHours;

  /**
   * The hours that the admin typed, one draft for each row. The save takes the
   * draft of the row behind the confirmation.
   */
  let drafts = $state<Record<string, string>>(
    untrack(() =>
      Object.fromEntries(
        data.courses.map((course) => [course.id, String(course.defaultHours)])
      )
    )
  );
  let pending = $state<CourseRow | null>(null);
  let confirmOpen = $state(false);
  let saved = $state(false);
  let saveForm = $state<HTMLFormElement | null>(null);

  const courseSuper = untrack(() =>
    superForm(data.form, {
      onUpdate: async ({ result }) => {
        if (result.type !== "success") {
          saved = false;
          return;
        }
        saved = true;
        await invalidateAll();
      },
      validators: zod4Client(courseHoursSchema),
    })
  );
  const { form: saveData, enhance: saveEnhance, message, errors } = courseSuper;

  const announcement = $derived.by(() => {
    if ($message) {
      return $message;
    }
    if (saved) {
      return entry.announce;
    }
    return `${formatCount(data.courses.length, "course")} in the catalog.`;
  });

  const confirmDescription = $derived(
    pending === null
      ? ""
      : `${pending.code} holds ${drafts[pending.id] ?? pending.defaultHours} default hours. A new placement copies the new hours. A live placement keeps the hours that it copied.`
  );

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

  const openConfirm = (course: CourseRow) => {
    pending = course;
    confirmOpen = true;
  };

  const confirmSave = async () => {
    if (pending === null) {
      return;
    }
    saved = false;
    $saveData.id = pending.id;
    $saveData.hours = Number(drafts[pending.id] ?? pending.defaultHours);
    await tick();
    saveForm?.requestSubmit();
  };
</script>

{#snippet programCell(course: CourseRow)}
  <div class="min-w-0">
    <p class="text-sm font-semibold uppercase text-foreground">
      {course.programCode}
    </p>
    <p class="truncate text-[13px] text-muted-foreground">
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
  <div class="grid gap-1.5">
    <Input
      aria-label={`Default hours for ${course.code}`}
      class="w-28"
      disabled={!data.canUpdate}
      max={1000}
      min={1}
      step={1}
      type="number"
      bind:value={drafts[course.id]}
    />
    {#if data.canUpdate && pending?.id === course.id}
      <Field.Error errors={fieldErrors($errors.hours)} />
    {/if}
  </div>
{/snippet}

{#snippet placementCell(course: CourseRow)}
  <span class="text-sm text-muted-foreground tabular-nums">
    {course.livePlacementCount}
  </span>
{/snippet}

{#snippet actionCell(course: CourseRow)}
  {#if data.canUpdate}
    <Button
      size="sm"
      type="button"
      variant="outline"
      onclick={() => openConfirm(course)}
    >
      Save
    </Button>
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
    <div class="flex items-end justify-between gap-3">
      <div class="grid gap-1.5">
        <label
          class="text-[13px] font-semibold text-foreground"
          for={`hours-${course.id}`}
        >
          Default hours
        </label>
        <Input
          class="w-28"
          disabled={!data.canUpdate}
          id={`hours-${course.id}`}
          max={1000}
          min={1}
          step={1}
          type="number"
          bind:value={drafts[course.id]}
        />
      </div>
      {#if data.canUpdate}
        <Button
          size="sm"
          type="button"
          variant="outline"
          onclick={() => openConfirm(course)}
        >
          Save
        </Button>
      {/if}
    </div>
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

<div class="space-y-6">
  <PageHeader
    description="Set the default OJT hours for one program. The program and the course stay fixed."
    title="Courses"
  >
    {#snippet actions()}
      <Button href="/admin/sections" variant="outline">Back to sections</Button>
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  {#if saved}
    <Banner description={entry.success} tone="success" />
  {/if}

  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  <Banner
    description="A saved change applies to new placements. A live placement keeps the hours that it copied."
    tone="info"
  />

  <Card>
    <CardHeader class="flex flex-wrap items-center justify-between gap-2">
      <CardTitle class="text-lg font-semibold">OJT courses</CardTitle>
      <p class="text-sm text-muted-foreground">
        {formatCount(data.courses.length, "course")}
      </p>
    </CardHeader>

    <CardContent>
      <DataTable
        {columns}
        empty={emptyState}
        frame={false}
        getRowId={(course) => course.id}
        {mobileCard}
        rows={data.courses}
      />

      <form
        action="?/saveHours"
        bind:this={saveForm}
        class="hidden"
        method="post"
        use:saveEnhance
      >
        <input name="id" type="hidden" bind:value={$saveData.id} />
        <input name="hours" type="hidden" bind:value={$saveData.hours} />
      </form>
    </CardContent>
  </Card>
</div>

<ConfirmDialog
  bind:open={confirmOpen}
  confirmLabel="Save the hours"
  description={confirmDescription}
  onConfirm={confirmSave}
  reason="none"
  title="Save the OJT hours?"
/>
