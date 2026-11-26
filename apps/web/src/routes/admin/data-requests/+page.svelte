<script lang="ts">
  import type { DataRequestRow } from "@catalyst-v2/core/reporting"
  import { tick, untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    FilterBar,
    FilterSelect,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn, StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from "#lib/components/ui/dialog/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { formatCount, formatDate, formatStatus } from "#lib/admin/format.ts"
  import { buildOptions } from "#lib/admin/filter-options.ts"
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { DataRequestChoice } from "./schema.js"
  import { dataRequestDecisionSchema } from "./schema.js"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.decisionForm, {
      validators: zod4Client(dataRequestDecisionSchema),
    })
  )
  const { form: decisionData, enhance, errors, submit } = superform

  let pending = $state<{ choice: DataRequestChoice; row: DataRequestRow } | null>(
    null
  )
  let formOpen = $state(false)
  let confirmOpen = $state(false)

  const stateTones: Record<string, StatusTone> = {
    approved: "success",
    rejected: "danger",
    submitted: "attention",
  }
  const toneFor = (status: string) => stateTones[status] ?? "neutral"

  const statusOptions = buildOptions("All states", [
    "submitted",
    "approved",
    "rejected",
  ])

  const choiceLabels: Record<DataRequestChoice, string> = {
    approved: "Approve",
    rejected: "Reject",
  }

  const isFiltered = $derived(data.status !== "")
  const countText = $derived(`${formatCount(data.rows.length, "request")} match.`)

  const chips = $derived(
    isFiltered
      ? [{ id: "status", label: `State: ${formatStatus(data.status)}` }]
      : []
  )

  const clientErrors = $derived([
    ...fieldErrors($errors.actionTaken),
    ...fieldErrors($errors.reason),
    ...fieldErrors($errors.id),
  ])

  // The action taken is the one typed field, so the confirm step waits for it.
  const actionTooShort = $derived($decisionData.actionTaken.trim().length < 3)

  const start = (row: DataRequestRow, choice: DataRequestChoice) => {
    pending = { choice, row }
    $decisionData.actionTaken = ""
    $decisionData.decision = choice
    $decisionData.id = row.id
    $decisionData.reason = ""
    formOpen = true
  }

  const toConfirm = async () => {
    formOpen = false
    await tick()
    confirmOpen = true
  }

  // The hidden fields carry the reason, so the form data must reach the DOM
  // before the submit reads it.
  const confirmDecision = async (reason: string) => {
    $decisionData.reason = reason
    await tick()
    submit()
  }

  const columns = (): DataTableColumn<DataRequestRow>[] => [
    { cell: studentCell, header: "Student", key: "studentName", sortable: true },
    { cell: typeCell, header: "Type", key: "type", sortable: true, filterable: true, filterLabel: formatStatus },
    { cell: stateCell, header: "State", key: "status", sortable: true },
    { cell: ageCell, header: "Age", key: "ageSchoolDays", sortable: true },
    { cell: decisionCell, header: "Decision", key: "decision", sortable: true },
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]
</script>

{#snippet studentCell(row: DataRequestRow)}
  <div class="grid gap-0.5">
    <span class="text-sm font-semibold text-foreground">{row.studentName}</span>
    <span class="font-mono text-[12px] text-muted-foreground">
      {row.studentId}
    </span>
  </div>
{/snippet}

{#snippet typeCell(row: DataRequestRow)}
  <span class="text-sm text-foreground">{formatStatus(row.type)}</span>
{/snippet}

{#snippet stateCell(row: DataRequestRow)}
  <StatusBadge label={formatStatus(row.status)} tone={toneFor(row.status)} />
{/snippet}

{#snippet ageCell(row: DataRequestRow)}
  <div class="flex flex-wrap items-center gap-2">
    <span class="text-sm text-foreground tabular-nums">
      {formatCount(row.ageSchoolDays, "school day")}
    </span>
    {#if row.overdue}
      <StatusBadge label="Overdue" tone="warning" />
    {/if}
  </div>
{/snippet}

{#snippet decisionCell(row: DataRequestRow)}
  {#if row.decision === null}
    <span class="text-[13px] text-muted-foreground">Waiting for a decision</span>
  {:else}
    <div class="grid gap-0.5">
      <span class="text-sm text-foreground">{row.actionTaken}</span>
      <span class="text-[13px] text-muted-foreground">
        {row.decidedByName ?? "An admin"} · {formatDate(row.decidedAt)}
      </span>
    </div>
  {/if}
{/snippet}

{#snippet actionCell(row: DataRequestRow)}
  {#if data.canDecide && row.status === "submitted"}
    <div class="flex flex-wrap justify-end gap-2">
      <Button onclick={() => start(row, "approved")} size="sm" type="button">
        Approve
      </Button>
      <Button
        onclick={() => start(row, "rejected")}
        size="sm"
        type="button"
        variant="outline"
      >
        Reject
      </Button>
    </div>
  {:else}
    <span class="text-[13px] text-muted-foreground">No decision</span>
  {/if}
{/snippet}

{#snippet mobileCard(row: DataRequestRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold text-foreground">
          {row.studentName}
        </p>
        <p class="truncate font-mono text-[12px] text-muted-foreground">
          {row.studentId}
        </p>
      </div>
      <StatusBadge label={formatStatus(row.status)} tone={toneFor(row.status)} />
    </div>
    <p class="text-[13px] text-muted-foreground">
      {formatStatus(row.type)} · {formatCount(row.ageSchoolDays, "school day")}
    </p>
    {#if data.canDecide && row.status === "submitted"}
      <div class="flex flex-wrap gap-2">
        <Button onclick={() => start(row, "approved")} size="sm" type="button">
          Approve
        </Button>
        <Button
          onclick={() => start(row, "rejected")}
          size="sm"
          type="button"
          variant="outline"
        >
          Reject
        </Button>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={isFiltered
      ? "No request matches this state. Clear the filter to read every request."
      : "A request appears here after a student asks for the record."}
    title={isFiltered ? "No request matches this state." : "No request waits."}
  />
{/snippet}

<div class="grid gap-6">
  <PageHeader
    description={`Decide a request within ${data.limit} school days. A decision needs a reason and the action taken.`}
    title="Data requests"
  />

  <p class="sr-only" role="status">{form?.announce ?? ""}</p>

  {#if form?.notice}
    <Banner description={form.notice.text} tone={form.notice.tone} />
  {/if}

  {#if clientErrors.length > 0}
    <Banner
      description={clientErrors.map((entry) => entry.message).join(" ")}
      tone="error"
    />
  {/if}

  <FilterBar activeCount={Number(isFiltered)} {chips}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="request-status">State</Label>
          <FilterSelect
            class="w-48"
            id="request-status"
            name="status"
            options={statusOptions}
            value={data.status}
          />
        </div>
        <div class="flex items-center gap-2">
          <Button type="submit" variant="outline">Apply</Button>
          {#if isFiltered}
            <Button href="/admin/data-requests" variant="ghost">
              Clear all
            </Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <form method="POST" action="?/decide" use:enhance>
    <input
      bind:value={$decisionData.actionTaken}
      name="actionTaken"
      type="hidden"
    />
    <input bind:value={$decisionData.decision} name="decision" type="hidden" />
    <input bind:value={$decisionData.id} name="id" type="hidden" />
    <input bind:value={$decisionData.reason} name="reason" type="hidden" />

    {#if data.rows.length === 0}
      {@render emptyState()}
    {:else}
      <div class="grid gap-3">
        <p class="text-[13px] text-muted-foreground">{countText}</p>
        <DataTable
          caption={countText}
          columns={columns()}
          empty={emptyState}
          getRowId={(row) => row.id}
          mobileCard={mobileCard}
          rows={data.rows}
        />
      </div>
    {/if}
  </form>
</div>

<Dialog bind:open={formOpen}>
  <DialogContent class="sm:max-w-[560px]">
    <DialogHeader>
      <DialogTitle>
        {pending ? choiceLabels[pending.choice] : "Decide"} the request
      </DialogTitle>
      <DialogDescription>
        {pending
          ? `${pending.row.studentName} asked for ${formatStatus(pending.row.type).toLowerCase()}. The student sees the reason and the action taken.`
          : "The student sees the reason and the action taken."}
      </DialogDescription>
    </DialogHeader>

    {#if pending}
      <div class="grid gap-1 rounded-lg border border-border bg-muted/40 p-3">
        <p class="text-sm leading-6 text-foreground">{pending.row.details}</p>
        <p class="text-[13px] text-muted-foreground">
          {formatCount(pending.row.ageSchoolDays, "school day")} old. The limit is
          {data.limit} school days.
        </p>
      </div>
    {/if}

    <Field.Field data-invalid={$errors.actionTaken ? true : undefined}>
      <Field.Label for="action-taken">Action taken *</Field.Label>
      <Textarea
        aria-invalid={$errors.actionTaken ? true : undefined}
        bind:value={$decisionData.actionTaken}
        id="action-taken"
        placeholder="For example: sent a copy of the record."
      />
      <Field.Description>
        One short sentence on what the school did.
      </Field.Description>
      <Field.Error errors={fieldErrors($errors.actionTaken)} />
    </Field.Field>

    <DialogFooter>
      <Button onclick={() => (formOpen = false)} type="button" variant="secondary">
        Cancel
      </Button>
      <Button onclick={toConfirm} type="button" disabled={actionTooShort}>
        {pending ? choiceLabels[pending.choice] : "Confirm"}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

<ConfirmDialog
  bind:open={confirmOpen}
  cancelLabel="Cancel"
  confirmLabel={pending ? choiceLabels[pending.choice] : "Confirm"}
  danger={pending?.choice === "rejected"}
  description={pending?.choice === "rejected"
    ? "Write the reason. The student sees the reason and the request stays on the record."
    : "Write the reason. The student is told and the decision shows on the record."}
  onConfirm={confirmDecision}
  reason="required"
  reasonLabel="Reason"
  reasonPlaceholder="At least 10 characters. The student sees this reason."
  title={pending
    ? `${choiceLabels[pending.choice]} this request?`
    : "Decide this request?"}
/>
