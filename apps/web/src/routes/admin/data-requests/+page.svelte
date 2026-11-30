<script lang="ts">
  import type { DataRequestRow } from "@catalyst-v2/core/reporting"
  import CheckIcon from "@lucide/svelte/icons/check"
  import XIcon from "@lucide/svelte/icons/x"
  import { tick, untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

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
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { DataRequestChoice } from "./schema.js"
  import { dataRequestDecisionSchema } from "./schema.js"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  /** The sentence the action returned, without the bracket hint. */
  const noticeText = (body: unknown): string => {
    if (body === null || typeof body !== "object") {
      return ""
    }
    const { notice } = body as { notice?: unknown }
    if (notice === null || typeof notice !== "object") {
      return ""
    }
    const { text } = notice as { text?: unknown }
    // The feedback register adds a full stop. A reason may already end one.
    return typeof text === "string"
      ? withoutBracketHint(text).replace(/\.{2,}$/u, ".")
      : ""
  }

  // State lives above the form so the action callbacks can read it.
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

  // A plain flag: the drawer closes after the row list reloads, not before.
  let closeAfterUpdate = false
  // A success closes the drawer onto its own inline result.
  let closeToResult = false
  // The row button that opened the drawer, so focus can return to it.
  let triggerEl: HTMLElement | null = null

  const superform = untrack(() =>
    superForm(data.decisionForm, {
      validators: zod4Client(dataRequestDecisionSchema),
      // A field reports only when the person leaves it, never per keystroke.
      validationMethod: "onblur",
      // The drawer owns the fields. A close clears them, not the form reset.
      resetForm: false,
      onUpdate: ({ result }) => {
        if (submittingChoice === null) {
          return
        }
        if (result.type === "success") {
          successText = noticeText(result.data) || "The request is decided."
          closeAfterUpdate = true
          return
        }
        if (result.type === "failure") {
          failureText = noticeText(result.data)
        }
      },
      onUpdated: () => {
        if (!closeAfterUpdate) {
          return
        }
        closeAfterUpdate = false
        closeToResult = true
        drawerOpen = false
      },
    })
  )

  const {
    form: decisionData,
    enhance,
    errors,
    submitting,
    submit,
    validate,
    validateForm,
  } = superform

  const stateTones: Record<string, StatusTone> = {
    approved: "success",
    rejected: "danger",
    submitted: "warning",
  }
  const toneFor = (status: string) => stateTones[status] ?? "neutral"

  const statusOptions = buildOptions("All states", [
    "submitted",
    "approved",
    "rejected",
  ])

  const isFiltered = $derived(data.status !== "")
  const countText = $derived(matchCount(data.rows.length, "request"))

  const chips = $derived(
    isFiltered
      ? [{ id: "status", label: `State: ${formatStatus(data.status)}` }]
      : []
  )

  const actionTakenErrors = $derived(fieldErrors($errors.actionTaken))
  const reasonErrors = $derived(fieldErrors($errors.reason))

  const actionTakenDescribedBy = $derived(
    actionTakenErrors.length > 0
      ? "action-taken-hint action-taken-error"
      : "action-taken-hint"
  )
  const reasonDescribedBy = $derived(
    reasonErrors.length > 0 ? "reason-hint reason-error" : "reason-hint"
  )

  // An outside click must not throw away typed words.
  const hasDraft = $derived(
    $decisionData.actionTaken.trim() !== "" || $decisionData.reason.trim() !== ""
  )

  const openDrawer = (row: DataRequestRow, event: MouseEvent) => {
    const origin = event.currentTarget
    triggerEl = origin instanceof HTMLElement ? origin : null
    activeRow = row
    failureText = ""
    successText = ""
    submittingChoice = null
    $decisionData.actionTaken = ""
    $decisionData.reason = ""
    $decisionData.decision = "approved"
    $decisionData.id = row.id
    // A fresh decision starts with no error from the last one.
    errors.set({}, { force: true })
    drawerOpen = true
  }

  const handleOpenChange = (next: boolean) => {
    // A running request must finish where it started.
    if (!next && $submitting) {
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
    if (closeToResult) {
      closeToResult = false
      // The row button leaves when the row is decided. Its result takes focus.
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
    if ($submitting) {
      return
    }
    failureText = ""

    const checked = await validateForm({ focusOnError: false, update: true })
    if (!checked.valid) {
      if (fieldErrors(checked.errors.actionTaken).length > 0) {
        actionTakenEl?.focus()
      } else {
        reasonEl?.focus()
      }
      return
    }

    $decisionData.decision = choice
    submittingChoice = choice
    await tick()
    submit()
  }

  // On a narrow screen the sheet fills the visual viewport, so the footer sits
  // above the on-screen keyboard.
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
    {#snippet children()}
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
          columns={columns()}
          empty={emptyState}
          getRowId={(row) => row.id}
          mobileCard={mobileCard}
          rows={data.rows}
          {page}
          {pageSize}
        />

        {#if data.rows.length > pageSize}
          <DataTablePagination
            bind:page
            bind:pageSize
            total={data.rows.length}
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
    aria-busy={$submitting ? "true" : undefined}
    class="gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:max-w-full sm:data-[side=right]:max-w-[30rem]"
    escapeKeydownBehavior={$submitting ? "ignore" : "close"}
    interactOutsideBehavior={hasDraft || $submitting ? "ignore" : "close"}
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
          <Button {...props} disabled={$submitting} size="icon-lg" variant="ghost">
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
          class="grid gap-2 rounded-lg border border-border bg-muted/40 p-3"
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

      <Field.Field
        data-invalid={actionTakenErrors.length > 0 ? true : undefined}
      >
        <Field.Label for="action-taken">
          Action taken <span aria-hidden="true">*</span>
        </Field.Label>
        <Textarea
          aria-describedby={actionTakenDescribedBy}
          aria-invalid={actionTakenErrors.length > 0 ? true : undefined}
          aria-required="true"
          bind:ref={actionTakenEl}
          bind:value={$decisionData.actionTaken}
          id="action-taken"
          onblur={() => void validate("actionTaken")}
          placeholder="For example: sent a copy of the record."
          required
        />
        <Field.Description id="action-taken-hint">
          One short sentence on what the school did.
        </Field.Description>
        <Field.Error errors={actionTakenErrors} id="action-taken-error" />
      </Field.Field>

      <Field.Field data-invalid={reasonErrors.length > 0 ? true : undefined}>
        <Field.Label for="reason">
          Reason <span aria-hidden="true">*</span>
        </Field.Label>
        <Textarea
          aria-describedby={reasonDescribedBy}
          aria-invalid={reasonErrors.length > 0 ? true : undefined}
          aria-required="true"
          bind:ref={reasonEl}
          bind:value={$decisionData.reason}
          id="reason"
          onblur={() => void validate("reason")}
          placeholder="At least 10 characters. The student sees this reason."
          required
        />
        <Field.Description id="reason-hint">
          The student sees the reason and the action taken.
        </Field.Description>
        <Field.Error errors={reasonErrors} id="reason-error" />
      </Field.Field>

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
          disabled={$submitting}
          loading={$submitting && submittingChoice === "rejected"}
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
          disabled={$submitting}
          loading={$submitting && submittingChoice === "approved"}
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
