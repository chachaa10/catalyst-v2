<script lang="ts">
  import type { StaffAccount, StaffRole } from "@catalyst-v2/core/identity"
  import { deactivateAccountSchema, staffRoleSchema } from "@catalyst-v2/core/identity/contract"
  import UserPlusIcon from "@lucide/svelte/icons/user-plus"
  import { createForm } from "@tanstack/svelte-form"
  import { createQuery, useQueryClient } from "@tanstack/svelte-query"
  import { z } from "zod"

  import {
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    FilterSelect,
    PageHeader,
    StatusBadge,
    UndoBar,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn } from "#lib/components/app/index.js"
  import { matchCount } from "#lib/admin/format.ts"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import type { PageProps } from "./$types"
  import { failureText } from "@/routes/admin/admin-action-transport.js"
  import { staffRowsOptions, writeStaff } from "./staff-query.js"
  import { reactivateAccountSchema } from "./schema.js"

  const reasonMinLength = 10
  const undoReason = "Undo the reactivation."
  const undoSeconds = 8

  let { data, form }: PageProps = $props()

  const client = useQueryClient()
  const options = $derived(staffRowsOptions(client, data.scope, data))
  const query = createQuery(() => options)
  const rows = $derived(query.data?.rows ?? data.rows)
  const blockedStaff = $derived(query.data?.blockedStaff ?? data.blockedStaff)
  const setupLoaded = $derived(query.data?.setupLoaded ?? data.setupLoaded)

  let roleFilter = $state<"all" | StaffRole>("all")
  let stateFilter = $state("all")
  let panelKey = $state("")
  let panelError = $state("")
  let undoOpen = $state(false)
  let undoRow = $state<StaffAccount | null>(null)
  let page = $state(1)
  let pageSize = $state(20)
  let resultFailure = $state("")

  const failureDataSchema = z.object({
    error: z.string().optional(),
    message: z.string().optional(),
  })

  interface FailureTextData {
    [key: string]: string | undefined
    error?: string
    message?: string
  }

  const roleLabel = (role: string) => role.charAt(0).toUpperCase() + role.slice(1)

  const roleOptions = ["all", ...staffRoleSchema.options] as const

  const roleChoices = $derived(
    roleOptions.map((role) => ({
      label: role === "all" ? "All roles" : roleLabel(role),
      value: role,
    }))
  )

  const stateLabel = (state: string) =>
    state.charAt(0).toUpperCase() + state.slice(1)

  const stateChoices = $derived([
    { label: "All states", value: "all" },
    ...[...new Set(rows.map((row) => row.state))].toSorted().map((state) => ({
      label: stateLabel(state),
      value: state,
    })),
  ])

  const rowKey = (row: StaffAccount) => `${row.id}-${row.role}`

  const filteredRows = $derived(
    rows.filter(
      (row) =>
        (roleFilter === "all" || row.role === roleFilter) &&
        (stateFilter === "all" || row.state === stateFilter)
    )
  )

  const stateTone = (state: string)=> {
    if (state === "active") {
      return "active"
    }

    if (state === "invited") {
      return "attention"
    }

    return "danger"
  }

  const scopeLabel = (row: StaffAccount) =>
    row.scopeType ? roleLabel(row.scopeType) : "Not set"

  const message = $derived(form?.message ?? null)

  const failed = $derived(
    resultFailure || (form && "ok" in form && !form.ok ? message : null)
  )

  const announcement = $derived(matchCount(filteredRows.length, "account"))

  const panelReasonId = (row: StaffAccount) =>
    `deactivate-reason-${rowKey(row)}`

  const panelHintId = (row: StaffAccount) => `deactivate-hint-${rowKey(row)}`
  const panelErrorId = (row: StaffAccount) => `deactivate-error-${rowKey(row)}`

  const submit = (
    action: "deactivate" | "reactivate",
    values: Record<string, string>
  ) => {
    resultFailure = ""

    return writeStaff(client, options, data.scope, action, values)
  }

  const deactivateForm = createForm(() => ({
    defaultValues: { reason: "", userId: "" },
    onSubmit: async ({ formApi, value }) => {
      const result = await submit("deactivate", {
        reason: value.reason,
        userId: value.userId,
      })

      if (result.type === "success") {
        panelKey = ""
        formApi.reset({ reason: "", userId: "" })
        panelError = ""

        return
      }

      if (result.type === "failure") {
        const parsedFailure = failureDataSchema.safeParse(result.data)

        const failureData: FailureTextData = {}

        if (parsedFailure.success && parsedFailure.data.error !== undefined) {
          failureData.error = parsedFailure.data.error
        }

        if (parsedFailure.success && parsedFailure.data.message !== undefined) {
          failureData.message = parsedFailure.data.message
        }

        panelError = withoutBracketHint(
          failureText(
            failureData,
            "The account was not deactivated. Try again."
          )
        )

        return
      }

      panelError = "The account was not deactivated. Try again."
    },
    validators: { onBlur: deactivateAccountSchema, onSubmit: deactivateAccountSchema },
  }))

  const deactivating = deactivateForm.useSelector((state) => state.isSubmitting)

  const reactivateForm = createForm(() => ({
    defaultValues: { userId: "" },
    onSubmit: async ({ formApi, value }) => {
      const row = rows.find((account) => account.id === value.userId) ?? null
      const result = await submit("reactivate", { userId: value.userId })
      formApi.reset({ userId: "" })

      if (result.type === "success") {
        undoRow = row
        undoOpen = row !== null && data.canReactivate
      }
    },
    validators: { onSubmit: reactivateAccountSchema },
  }))

  const reactivating = reactivateForm.useSelector((state) => state.isSubmitting)

  const openDeactivate = (row: StaffAccount) => {
    panelKey = rowKey(row)
    deactivateForm.setFieldValue("userId", row.id)
    deactivateForm.setFieldValue("reason", "")
    panelError = ""
  }

  const closeDeactivate = () => {
    panelKey = ""
    deactivateForm.reset({ reason: "", userId: "" })
    panelError = ""
  }

  const undoReactivation = () => {
    const row = undoRow

    if (!row) {
      return
    }

    undoOpen = false
    deactivateForm.setFieldValue("userId", row.id)
    deactivateForm.setFieldValue("reason", undoReason)
    void deactivateForm.handleSubmit()
  }

  type TextFieldValue = bigint | boolean | number | string;

  const isTextFieldValue = (value: unknown): value is TextFieldValue =>
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint";

  const isMessageCarrier = (value: unknown): value is { message: unknown } =>
    typeof value === "object" && value !== null && "message" in value;

  const textOf = (value: TextFieldValue | null | undefined) =>
    value === null || value === undefined ? "" : String(value);

  const reasonError = (field: { state: { meta: { errors: unknown[] } } }) =>
    field.state.meta.errors
      .map((entry) => {
        if (isMessageCarrier(entry)) {
          return textOf(
            isTextFieldValue(entry.message) ? entry.message : null
          );
        }

        return textOf(isTextFieldValue(entry) ? entry : null);
      })
      .filter(Boolean)

  const roleName = (role: string) => {
    if (role === "auditor") {
      return "Company Auditor"
    }

    if (role === "adviser") {
      return "OJT Adviser"
    }

    return roleLabel(role)
  }

  const workOf = (row: (typeof blockedStaff)[number]) =>
    [
      row.courseIds.length > 0
        ? `${row.courseIds.length} ${row.courseIds.length === 1 ? "section course" : "section courses"}`
        : null,
      row.placementIds.length > 0
        ? `${row.placementIds.length} ${row.placementIds.length === 1 ? "live placement" : "live placements"}`
        : null,
      row.reviewRequestIds.length > 0
        ? `${row.reviewRequestIds.length} ${row.reviewRequestIds.length === 1 ? "open review request" : "open review requests"}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ")
</script>

{#snippet nameCell(row: StaffAccount)}
  <div class="min-w-0">
    <p class="font-medium text-foreground">{row.name}</p>
    <p class="text-[13px] text-muted-foreground">{row.email}</p>
  </div>
{/snippet}

{#snippet roleCell(row: StaffAccount)}
  {roleLabel(row.role)}
{/snippet}

{#snippet scopeCell(row: StaffAccount)}
  {scopeLabel(row)}
{/snippet}

{#snippet stateCell(row: StaffAccount)}
  <StatusBadge label={stateLabel(row.state)} tone={stateTone(row.state)} />
{/snippet}

{#snippet reactivateButton(rowId: string, label: string, variant: "outline" | "ghost" = "ghost")}
  <form
    action="?/reactivate"
    method="post"
    onsubmit={(event) => {
      event.preventDefault()
      if (!reactivating.current) {
        reactivateForm.setFieldValue("userId", rowId)
        void reactivateForm.handleSubmit()
      }
    }}
  >
    <input name="userId" type="hidden" value={rowId} />
    <Button
      class="min-h-11"
      disabled={reactivating.current}
      size="sm"
      type="submit"
      {variant}
    >
      {label}
    </Button>
  </form>
{/snippet}

{#snippet actionCell(row: StaffAccount)}
  {#if row.state === "invited"}
    <span class="text-[13px] text-muted-foreground">
      The link waits for 48 hours.
    </span>
  {:else if row.state === "active"}
    {#if data.canDeactivate}
      {#if panelKey === rowKey(row)}
        <form
          action="?/deactivate"
          class="grid gap-2"
          method="post"
          onsubmit={(event) => {
            event.preventDefault()
            if (!deactivating.current) {
              void deactivateForm.handleSubmit()
            }
          }}
        >
          <deactivateForm.Field name="userId">
            {#snippet children(field)}
              <input name={field.name} type="hidden" value={field.state.value} />
            {/snippet}
          </deactivateForm.Field>
          <div class="grid w-72 gap-2 rounded-lg border border-border bg-card p-3">
            <deactivateForm.Field name="reason">
              {#snippet children(field)}
                {@const errors = panelError ? [panelError] : reasonError(field)}
                <Label class="font-semibold text-foreground" for={panelReasonId(row)}>
                  Reason
                </Label>
                <Textarea
                  aria-describedby={errors.length
                    ? `${panelHintId(row)} ${panelErrorId(row)}`
                    : panelHintId(row)}
                  aria-invalid={errors.length ? "true" : undefined}
                  aria-required="true"
                  id={panelReasonId(row)}
                  maxlength={500}
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => {
                    field.handleChange(event.currentTarget.value)
                    panelError = ""
                  }}
                  placeholder="Why does this account lose access?"
                  value={field.state.value}
                />
                <p
                  class="text-[13px] leading-5 text-muted-foreground"
                  id={panelHintId(row)}
                >
                  Required. Use {reasonMinLength} characters or more. The reason
                  stays on the audit row.
                </p>
                {#if errors.length}
                  <p
                    class="text-sm font-medium text-danger-ink"
                    id={panelErrorId(row)}
                    role="alert"
                  >
                    {errors[0]}
                  </p>
                {/if}
                <div class="flex flex-wrap items-center gap-2">
                  <Button
                    class="min-h-11"
                    disabled={deactivating.current ||
                      field.state.value.trim().length < reasonMinLength}
                    type="submit"
                    variant="destructive"
                  >
                    Deactivate account
                  </Button>
                  <Button
                    class="min-h-11"
                    onclick={closeDeactivate}
                    type="button"
                    variant="ghost"
                  >
                    Cancel
                  </Button>
                </div>
              {/snippet}
            </deactivateForm.Field>
          </div>
        </form>
      {:else}
        <Button
          class="min-h-11 text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
          onclick={() => openDeactivate(row)}
          size="sm"
          type="button"
          variant="ghost"
        >
          Deactivate
        </Button>
      {/if}
    {/if}
  {:else if data.canReactivate}
    {@render reactivateButton(row.id, "Reactivate")}
  {/if}
{/snippet}

{#snippet emptyState()}
  <EmptyState
    title="No staff account matches this role."
    description="Choose another role to see more accounts."
  />
{/snippet}

{#snippet mobileCard(row: StaffAccount)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="font-semibold text-foreground">{row.name}</p>
        <p class="text-[13px] text-muted-foreground">{row.email}</p>
      </div>
      <StatusBadge label={stateLabel(row.state)} tone={stateTone(row.state)} />
    </div>
    <p class="text-[13px] text-muted-foreground">
      {roleLabel(row.role)} · {scopeLabel(row)}
    </p>
  </div>
{/snippet}

<div class="space-y-6">
  <PageHeader
    title="Staff accounts"
    description="One list holds the admin, adviser, and auditor accounts."
  >
    {#snippet actions()}
      {#if data.canInvite}
        <Button href="/admin/staff/invite">
          <UserPlusIcon class="size-4" aria-hidden="true" />
          Invite a staff account
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <ActionFeedback message={failed} />

  <p role="status" class="sr-only">{announcement}</p>

  {#if rows.length === 0}
    <EmptyState
      title="No staff account yet. Invite one."
      description="The invitation sends one link that expires in 48 hours."
    >
      {#snippet action()}
        {#if data.canInvite}
          <Button href="/admin/staff/invite">
          <UserPlusIcon class="size-4" aria-hidden="true" />
          Invite a staff account
        </Button>
        {/if}
      {/snippet}
    </EmptyState>
  {:else}
    <FilterBar
      activeCount={Number(roleFilter !== "all") + Number(stateFilter !== "all")}
      onClear={() => {
        roleFilter = "all"
        stateFilter = "all"
      }}
    >
      <div class="grid min-w-0 flex-1 gap-1.5">
        <Label for="staff-role">Role</Label>
        <FilterSelect
          class="w-full"
          id="staff-role"
          options={roleChoices}
          value={roleFilter}
          onValueChange={(next: string) => {
            roleFilter = next as "all" | StaffRole
            page = 1
          }}
        />
      </div>
      <div class="grid min-w-0 flex-1 gap-1.5">
        <Label for="staff-state">State</Label>
        <FilterSelect
          class="w-full"
          id="staff-state"
          options={stateChoices}
          value={stateFilter}
          onValueChange={(next: string) => {
            stateFilter = next
            page = 1
          }}
        />
      </div>
    </FilterBar>

    <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
      <h2 class="text-lg font-semibold tracking-tight">All staff</h2>
      <p class="text-sm text-muted-foreground tabular-nums">
        {filteredRows.length} {filteredRows.length === 1 ? "account" : "accounts"}
      </p>
    </div>

    <DataTable
      rows={filteredRows}
      columns={[
        { key: "name", header: "Name", cell: nameCell, sortable: true },
        { key: "role", header: "Role", cell: roleCell, sortable: true },
        { key: "scope", header: "Scope", cell: scopeCell },
        { key: "state", header: "State", cell: stateCell, sortable: true },
        { key: "actions", header: "Action", cell: actionCell },
      ] satisfies DataTableColumn<StaffAccount>[]}
      caption="All staff accounts"
      captionHidden
      getRowId={rowKey}
      mobileCard={mobileCard}
      empty={emptyState}
      {page}
      {pageSize}
    />

    {#if filteredRows.length > pageSize}
      <DataTablePagination
        bind:page
        bind:pageSize
        total={filteredRows.length}
        pageSizes={[10, 20, 50]}
      />
    {/if}
  {/if}

  <section
    aria-labelledby="access-exceptions-title"
    class="grid gap-3 rounded-xl border border-border bg-card p-4"
    id="access-exceptions"
  >
    <div class="grid gap-1">
      <h2 id="access-exceptions-title" class="text-lg font-semibold text-foreground">
        Access exceptions
      </h2>
      <p class="text-[13px] text-muted-foreground">
        A staff account that cannot sign in and still names live work. Restore
        the account or move the work. The new owner decides the review.
      </p>
    </div>

    {#if !setupLoaded}
      <EmptyState
        title="The access status did not load."
        description="Retry the screen. Do not reactivate an account on a guess."
      />
    {:else if blockedStaff.length === 0}
      <EmptyState
        title="No access exception waits."
        description="Every staff account can sign in, or its work waits on nobody."
      />
    {:else}
      <ul aria-label="Staff with an access exception" class="grid gap-3">
        {#each blockedStaff as row (row.userId)}
          <li class="grid gap-2 rounded-lg border border-border bg-surface-subtle p-3">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold text-foreground">{row.name}</p>
                <p class="text-[13px] text-muted-foreground">{row.email}</p>
              </div>
              <StatusBadge label="Cannot sign in" tone="danger" />
            </div>
            <p class="text-sm text-foreground">
              {roleName(row.role)} · {workOf(row)}
            </p>
            <div class="flex flex-wrap items-center gap-2">
              {#if data.canReactivate}
                {@render reactivateButton(row.userId, `Reactivate ${row.name}`, "outline")}
              {/if}
              {#each row.placementIds as placementId (placementId)}
                <Button
                  href={`/admin/placements/${placementId}`}
                  size="sm"
                  variant="ghost"
                >
                  Move the live placement
                </Button>
              {/each}
              {#each row.courseIds as courseId (courseId)}
                <Button
                  href={`/admin/section-courses/${courseId}`}
                  size="sm"
                  variant="ghost"
                >
                  Change the section course adviser
                </Button>
              {/each}
            </div>
          </li>
        {/each}
      </ul>
      <p class="text-[13px] text-muted-foreground">
        The Admin does not clear a folder, record hours, accept a report, or
        decide a company check.
      </p>
    {/if}
  </section>

  <UndoBar
    bind:open={undoOpen}
    message={undoRow
      ? `${undoRow.name} can sign in again.`
      : "The account can sign in again."}
    onDismiss={() => (undoRow = null)}
    onUndo={undoReactivation}
    seconds={undoSeconds}
  />

  <form
    action="?/deactivate"
    class="hidden"
    method="post"
    onsubmit={(event) => {
      event.preventDefault()
      if (!deactivating.current) {
        void deactivateForm.handleSubmit()
      }
    }}
  >
    <input name="userId" type="hidden" value={undoRow?.id ?? ""} />
    <input name="reason" type="hidden" value={undoReason} />
  </form>
</div>
