<script lang="ts">
  import type { DataRequestRow } from "@catalyst-v2/core/reporting"
  import CheckIcon from "@lucide/svelte/icons/check"
  import XIcon from "@lucide/svelte/icons/x"
  import { createForm } from "@tanstack/svelte-form"
  import { createQuery, useQueryClient } from "@tanstack/svelte-query"
  import { Schema } from "effect"

  import {
    Banner,
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    FilterSelect,
    LoadingButton,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn, StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import {
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
  } from "#lib/components/ui/sheet/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { formatCount, formatDate, formatStatus, matchCount } from "#lib/admin/format.ts"
  import { buildOptions } from "#lib/admin/filter-options.ts"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"

  import type { DataRequestChoice } from "./schema.js"
  import { dataRequestDecisionSchema } from "./schema.js"
  import { dataRequestOptions, writeDecision } from "./decision-query.js"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const client = useQueryClient()

  const options = $derived(
    dataRequestOptions(client, data.scope, data.status, data.rows)
  )

  const query = createQuery(() => options)
  const rows = $derived(query.data ?? data.rows)

  let drawerOpen = $state(false)
  let activeRow = $state<DataRequestRow | null>(null)
  let pageRoot = $state<HTMLDivElement | null>(null)
  let contentEl = $state<HTMLElement | null>(null)
  let actionTakenEl = $state<HTMLTextAreaElement | null>(null)
  let reasonEl = $state<HTMLTextAreaElement | null>(null)
  let page = $state(1)
  let pageSize = $state(20)
  let submittingChoice = $state<DataRequestChoice | null>(null)
  let failureText = $state("")
  let successText = $state("")
  let sheetHeight = $state<number | null>(null)
  let triggerEl: HTMLElement | null = null

  const decisionForm = createForm(() => ({
    defaultValues: data.values,
    onSubmit: async ({ value, formApi }) => {
      const result = await writeDecision(client, options, data.scope, {
        actionTaken: value.actionTaken,
        decision: value.decision,
        id: value.id,
        reason: value.reason,
      })

      submittingChoice = null

      if (result.type === "success" && result.data && "notice" in result.data) {
        successText = withoutBracketHint(result.data.notice?.text ?? "The request is decided.").replace(/\.{2,}$/u, ".")
        drawerOpen = false
        formApi.reset(data.values)

        return
      }

      failureText =
        result.type === "failure" && result.data && "error" in result.data
          ? withoutBracketHint(result.data.error ?? "")
          : "The request was not decided. Try again."
    },
    onSubmitInvalid: () => {
      queueMicrotask(() => {
        actionTakenEl?.focus()
      })
    },
    validators: { onBlur: dataRequestDecisionSchema, onSubmit: dataRequestDecisionSchema },
  }))

  const submitting = decisionForm.useSelector((state) => state.isSubmitting)

  const isText = (value: unknown): value is string =>
    Schema.is(Schema.String)(value)

  const messages = (errors: unknown[]) =>
    errors.flatMap((entry) => {
      if (
        Schema.is(Schema.Record(Schema.String, Schema.Unknown))(entry) &&
        "message" in entry
      ) {
        return isText(entry["message"]) && entry["message"] !== ""
          ? [entry["message"]]
          : []
      }

      const text = entry === null || entry === undefined ? "" : String(entry)

      return text === "" ? [] : [text]
    })

  const stateTones = {
    approved: "success",
    rejected: "danger",
    submitted: "warning",
  } satisfies Partial<Record<DataRequestRow["status"], StatusTone>>

  const toneFor = (status: DataRequestRow["status"]) =>
    stateTones[status] ?? "neutral"

  const statusOptions = buildOptions("All states", [
    "submitted",
    "approved",
    "rejected",
  ])

  const isFiltered = $derived(data.status !== "")
  const countText = $derived(matchCount(rows.length, "request"))

  const chips = $derived(
    isFiltered
      ? [{ id: "status", label: `State: ${formatStatus(data.status)}` }]
      : []
  )

  const openDrawer = (row: DataRequestRow, event: MouseEvent) => {
    const origin = event.currentTarget
    triggerEl = origin instanceof HTMLElement ? origin : null
    activeRow = row
    failureText = ""
    successText = ""
    submittingChoice = null
    decisionForm.setFieldValue("actionTaken", "")
    decisionForm.setFieldValue("reason", "")
    decisionForm.setFieldValue("decision", "approved")
    decisionForm.setFieldValue("id", row.id)
    drawerOpen = true
  }

  const handleOpenChange = (next: boolean) => {
    if (!next && submitting.current) {
      return
    }

    drawerOpen = next
  }

  const focusActionTaken = (event: Event) => {
    event.preventDefault()
    requestAnimationFrame(() => {
      if (actionTakenEl) {
        actionTakenEl.focus()

        return
      }

      contentEl?.focus()
    })
  }

  const restoreFocus = (event: Event) => {
    event.preventDefault()
    const origin = triggerEl
    triggerEl = null

    if (successText) {
      const result = document.querySelector<HTMLElement>("#decision-result")

      if (result) {
        result.focus()

        return
      }
    }

    if (origin?.isConnected) {
      origin.focus()

      return
    }

    pageRoot?.focus()
  }

  const decide = async (choice: DataRequestChoice) => {
    if (submitting.current) {
      return
    }

    failureText = ""
    decisionForm.setFieldValue("decision", choice)
    submittingChoice = choice
    await decisionForm.handleSubmit()
  }

  $effect(() => {
    if (!drawerOpen) {
      sheetHeight = null

      return
    }

    const viewport = window.visualViewport

    if (!viewport) {
      return
    }

    const narrow = window.matchMedia("(max-width: 639px)")

    const measure = () => {
      sheetHeight = narrow.matches ? Math.round(viewport.height) : null
    }

    measure()
    viewport.addEventListener("resize", measure)
    narrow.addEventListener("change", measure)

    return () => {
      viewport.removeEventListener("resize", measure)
      narrow.removeEventListener("change", measure)
    }
  })

  const columns = () =>
    [
      { cell: studentCell, header: "Student", key: "studentName", sortable: true },
    { cell: typeCell, header: "Type", key: "type", sortable: true, filterable: true, filterLabel: formatStatus },
    { cell: stateCell, header: "State", key: "status", sortable: true },
    { cell: ageCell, header: "Age", key: "ageSchoolDays", sortable: true },
    { cell: decisionCell, header: "Decision", key: "decision", sortable: true },
      { align: "right", cell: actionCell, header: "Action", key: "action" },
    ] satisfies DataTableColumn<DataRequestRow>[]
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
      <StatusBadge label="Overdue" tone="attention" />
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
    <div class="flex justify-end">
      <Button
        aria-label={`Decide the request from ${row.studentName}`}
        class="min-h-11"
        onclick={(event) => openDrawer(row, event)}
        type="button"
        variant="outline"
      >
        Decide
      </Button>
    </div>
  {:else if row.status === "submitted"}
    <span class="text-[13px] text-muted-foreground">Waiting for another admin</span>
  {:else}
    <span class="text-[13px] text-muted-foreground">Decided</span>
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
        <Button
          aria-label={`Decide the request from ${row.studentName}`}
          class="min-h-11"
          onclick={(event) => openDrawer(row, event)}
          type="button"
          variant="outline"
        >
          Decide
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

<div bind:this={pageRoot} class="grid gap-6 focus:outline-none" tabindex="-1">
  <PageHeader
    description={`Decide a request within ${data.limit} school days. A decision needs a reason and the action taken.`}
    title="Data requests"
  />

  {#if successText}
    <div class="rounded-lg focus:outline-none" id="decision-result" tabindex="-1">
      <Banner description={successText} tone="success" />
    </div>
  {/if}

  <FilterBar class="sm:max-w-xl" activeCount={Number(isFiltered)} {chips}>
    <form class="grid w-full min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" method="get" novalidate>
      <div class="grid min-w-0 gap-1.5">
        <Label for="request-status">State</Label>
        <FilterSelect
          class="w-full"
          id="request-status"
          name="status"
          options={statusOptions}
          value={data.status}
        />
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button class="h-12" type="submit" variant="outline">Apply</Button>
        {#if isFiltered}
          <Button href="/admin/data-requests" variant="ghost">
            Clear all
          </Button>
        {/if}
      </div>
    </form>
  </FilterBar>

  <form
    method="POST"
    action="?/decide"
    onsubmit={(event) => {
      event.preventDefault()
      if (!submitting.current) {
        void decisionForm.handleSubmit()
      }
    }}
  >
    <decisionForm.Field name="actionTaken">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </decisionForm.Field>
    <decisionForm.Field name="decision">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </decisionForm.Field>
    <decisionForm.Field name="id">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </decisionForm.Field>
    <decisionForm.Field name="reason">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </decisionForm.Field>

    {#if rows.length === 0}
      {@render emptyState()}
    {:else}
      <div class="grid gap-3">
        <p class="text-[13px] text-muted-foreground">{countText}</p>
        <DataTable
          columns={columns()}
          empty={emptyState}
          getRowId={(row) => row.id}
          mobileCard={mobileCard}
          rows={rows}
          {page}
          {pageSize}
        />

        {#if rows.length > pageSize}
          <DataTablePagination
            bind:page
            bind:pageSize
            total={rows.length}
            pageSizes={[10, 20, 50]}
          />
        {/if}
      </div>
    {/if}
  </form>
</div>

<Sheet open={drawerOpen} onOpenChange={handleOpenChange}>
  <SheetContent
    bind:ref={contentEl}
    aria-busy={submitting.current ? "true" : undefined}
    class="gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:max-w-full sm:data-[side=right]:max-w-[30rem]"
    escapeKeydownBehavior={submitting.current ? "ignore" : "close"}
    interactOutsideBehavior={submitting.current ? "ignore" : "close"}
    onCloseAutoFocus={restoreFocus}
    onOpenAutoFocus={focusActionTaken}
    showCloseButton={false}
    side="right"
    style={sheetHeight === null ? undefined : `height: ${sheetHeight}px`}
  >
    <SheetHeader class="shrink-0 flex-row items-start justify-between gap-3 border-b border-border">
      <div class="grid min-w-0 gap-1">
        <SheetTitle class="text-base font-semibold text-foreground">
          Decide the request
        </SheetTitle>
        <SheetDescription>
          {activeRow
            ? `${activeRow.studentName} asked for ${formatStatus(activeRow.type).toLowerCase()}.`
            : "Choose approve or reject."}
        </SheetDescription>
      </div>
      <SheetClose>
        {#snippet child({ props })}
          <Button {...props} disabled={submitting.current} size="icon-lg" variant="ghost">
            <XIcon class="size-4" aria-hidden="true" />
            <span class="sr-only">Close</span>
          </Button>
        {/snippet}
      </SheetClose>
    </SheetHeader>

    <div class="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-4">
      {#if activeRow}
        <section
          aria-labelledby="request-summary-heading"
          class="grid gap-2 rounded-lg border border-border bg-card p-3"
        >
          <h3 class="text-sm font-semibold text-foreground" id="request-summary-heading">
            Request summary
          </h3>
          <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt class="text-muted-foreground">Student</dt>
            <dd class="min-w-0 text-foreground">
              {activeRow.studentName}
              {#if activeRow.studentId}
                <span class="block font-mono text-[12px] text-muted-foreground">
                  {activeRow.studentId}
                </span>
              {/if}
            </dd>
            <dt class="text-muted-foreground">Type</dt>
            <dd class="text-foreground">{formatStatus(activeRow.type)}</dd>
            <dt class="text-muted-foreground">Asked on</dt>
            <dd class="text-foreground">{formatDate(activeRow.createdAt)}</dd>
          </dl>
          <div class="grid gap-1 border-t border-border pt-2">
            <p class="text-[13px] font-medium text-muted-foreground">
              What they asked for
            </p>
            <p class="text-sm leading-6 text-foreground">{activeRow.details}</p>
            <p class="text-[13px] text-muted-foreground">
              {formatCount(activeRow.ageSchoolDays, "school day")} old. The limit
              is {data.limit} school days.
            </p>
          </div>
        </section>
      {/if}

      <decisionForm.Field name="actionTaken">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="action-taken">
              Action taken <span aria-hidden="true">*</span>
            </Field.Label>
            <Textarea
              aria-describedby={errors.length ? "action-taken-hint action-taken-error" : "action-taken-hint"}
              aria-invalid={errors.length ? true : undefined}
              aria-required="true"
              bind:ref={actionTakenEl}
              id="action-taken"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              placeholder="For example: sent a copy of the record."
              required
              value={field.state.value}
            />
            <Field.Description id="action-taken-hint">
              One short sentence on what the school did.
            </Field.Description>
            {#if errors.length}
              <Field.Error errors={errors.map((message) => ({ message }))} id="action-taken-error" />
            {/if}
          </Field.Field>
        {/snippet}
      </decisionForm.Field>

      <decisionForm.Field name="reason">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="reason">
              Reason <span aria-hidden="true">*</span>
            </Field.Label>
            <Textarea
              aria-describedby={errors.length ? "reason-hint reason-error" : "reason-hint"}
              aria-invalid={errors.length ? true : undefined}
              aria-required="true"
              bind:ref={reasonEl}
              id="reason"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              placeholder="At least 10 characters. The student sees this reason."
              required
              value={field.state.value}
            />
            <Field.Description id="reason-hint">
              The student sees the reason and the action taken.
            </Field.Description>
            {#if errors.length}
              <Field.Error errors={errors.map((message) => ({ message }))} id="reason-error" />
            {/if}
          </Field.Field>
        {/snippet}
      </decisionForm.Field>

      {#if failureText}
        <Banner description={failureText} tone="error" />
      {/if}
    </div>

    <SheetFooter
      class="shrink-0 gap-2 border-t border-border bg-popover pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div class="grid w-full gap-2 sm:grid-cols-2">
        <LoadingButton
          class="w-full whitespace-normal px-3 leading-tight"
          disabled={submitting.current}
          loading={submitting.current && submittingChoice === "rejected"}
          loadingLabel="Rejecting the request"
          onclick={() => void decide("rejected")}
          size="lg"
          type="button"
          variant="outline"
        >
          <XIcon class="size-4 shrink-0" aria-hidden="true" />
          Reject the request
        </LoadingButton>
        <LoadingButton
          class="w-full whitespace-normal px-3 leading-tight"
          disabled={submitting.current}
          loading={submitting.current && submittingChoice === "approved"}
          loadingLabel="Approving the request"
          onclick={() => void decide("approved")}
          size="lg"
          type="button"
        >
          <CheckIcon class="size-4 shrink-0" aria-hidden="true" />
          Approve the request
        </LoadingButton>
      </div>
    </SheetFooter>
  </SheetContent>
</Sheet>
