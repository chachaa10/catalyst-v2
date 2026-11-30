<script lang="ts">
  import type { SubmitFunction } from "$app/forms"
  import { enhance } from "$app/forms"
  import type { StaffAccount, StaffRole } from "@catalyst-v2/core/identity"
  import UserPlusIcon from "@lucide/svelte/icons/user-plus"
  import { staffRoleSchema } from "@catalyst-v2/core/identity/contract"
  import type { StatusTone, DataTableColumn } from "#lib/components/app/index.js"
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
  import { matchCount } from "#lib/admin/format.ts"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import type { PageProps } from "./$types"

  const reasonMinLength = 10
  const undoReason = "Undo the reactivation."
  const undoSeconds = 8

  let { data, form }: PageProps = $props()

  let roleFilter = $state<"all" | StaffRole>("all")
  let stateFilter = $state("all")
  let panelKey = $state("")
  let panelReason = $state("")
  let panelError = $state("")
  let undoOpen = $state(false)
  let undoRow = $state<StaffAccount | null>(null)
  let undoForm = $state<HTMLFormElement | null>(null)
  let page = $state(1)
  let pageSize = $state(20)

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
    ...[...new Set(data.rows.map((row) => row.state))].toSorted().map((state) => ({
      label: stateLabel(state),
      value: state,
    })),
  ])
  const rowKey = (row: StaffAccount) => `${row.id}-${row.role}`

  const rows = $derived(
    data.rows.filter(
      (row) =>
        (roleFilter === "all" || row.role === roleFilter) &&
        (stateFilter === "all" || row.state === stateFilter)
    )
  )

  const stateTone = (state: string): StatusTone => {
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

  const failed = $derived(form && "ok" in form && !form.ok ? message : null)
  const announcement = $derived(matchCount(rows.length, "account"))

  const panelReasonId = (row: StaffAccount) =>
    `deactivate-reason-${rowKey(row)}`
  const panelHintId = (row: StaffAccount) => `deactivate-hint-${rowKey(row)}`
  const panelErrorId = (row: StaffAccount) => `deactivate-error-${rowKey(row)}`

  const openDeactivate = (row: StaffAccount) => {
    panelKey = rowKey(row)
    panelReason = ""
    panelError = ""
  }

  const closeDeactivate = () => {
    panelKey = ""
    panelReason = ""
    panelError = ""
  }

  const failureText = (body: unknown, fallback: string) => {
    if (body === null || typeof body !== "object") {
      return fallback
    }
    const text = (body as { message?: unknown }).message
    if (typeof text !== "string" || text.trim() === "") {
      return fallback
    }
    return withoutBracketHint(text) || fallback
  }

  const deactivateEnhance: SubmitFunction = ({ cancel, formData }) => {
    if (String(formData.get("reason") ?? "").trim().length < reasonMinLength) {
      panelError = `The reason needs at least ${reasonMinLength} characters.`
      cancel()
      return
    }

    panelError = ""
    return async ({ result, update }) => {
      if (result.type === "failure") {
        panelError = failureText(
          result.data,
          "The account was not deactivated. Try again."
        )
        return
      }
      closeDeactivate()
      await update()
    }
  }

  const reactivateEnhance: SubmitFunction = ({ formData }) => {
    const userId = String(formData.get("userId") ?? "")
    const row = data.rows.find((account) => account.id === userId) ?? null
    return async ({ result, update }) => {
      if (result.type === "failure") {
        await update()
        return
      }
      undoRow = row
      undoOpen = row !== null && data.canDeactivate
      await update()
    }
  }

  const undoEnhance: SubmitFunction = ({ formData }) => {
    const reason = String(formData.get("reason") ?? "")
    return async ({ result, update }) => {
      const row = undoRow
      if (result.type === "failure" && row) {
        const inView = rows.some(
          (account) => rowKey(account) === rowKey(row)
        )
        if (inView) {
          undoOpen = false
          panelKey = rowKey(row)
          panelReason = reason
          panelError = failureText(
            result.data,
            "The account was not deactivated. Try again."
          )
          return
        }
      }
      undoOpen = false
      undoRow = null
      await update()
    }
  }

  const undoReactivation = () => {
    undoOpen = false
    undoForm?.requestSubmit()
  }

  const roleName = (role: string) => {
    if (role === "auditor") {
      return "Company Auditor"
    }
    if (role === "adviser") {
      return "OJT Adviser"
    }
    return roleLabel(role)
  }

  const workOf = (row: (typeof data.blockedStaff)[number]) =>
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

{#snippet actionCell(row: StaffAccount)}
  {#if row.state === "invited"}
    <span class="text-[13px] text-muted-foreground">
      The link waits for 48 hours.
    </span>
  {:else if row.state === "active"}
    {#if data.canDeactivate}
      <form
        action="?/deactivate"
        class="grid gap-2"
        method="post"
        use:enhance={deactivateEnhance}
      >
        <input type="hidden" name="userId" value={row.id} />
        {#if panelKey === rowKey(row)}
          <div
            class="grid w-72 gap-2 rounded-lg border border-border bg-surface-subtle p-3"
          >
            <Label class="font-semibold text-foreground" for={panelReasonId(row)}>
              Reason
            </Label>
            <Textarea
              aria-describedby={panelError
                ? `${panelHintId(row)} ${panelErrorId(row)}`
                : panelHintId(row)}
              aria-invalid={panelError ? "true" : undefined}
              aria-required="true"
              bind:value={panelReason}
              id={panelReasonId(row)}
              maxlength={500}
              name="reason"
              placeholder="Why does this account lose access?"
            />
            <p
              class="text-[13px] leading-5 text-muted-foreground"
              id={panelHintId(row)}
            >
              Required. Use {reasonMinLength} characters or more. The reason
              stays on the audit row.
            </p>
            {#if panelError}
              <p
                class="text-sm font-medium text-danger-ink"
                id={panelErrorId(row)}
                role="alert"
              >
                {panelError}
              </p>
            {/if}
            <div class="flex flex-wrap items-center gap-2">
              <Button
                class="min-h-11"
                disabled={panelReason.trim().length < reasonMinLength}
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
          </div>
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
      </form>
    {/if}
  {:else if data.canReactivate}
    <form action="?/reactivate" method="post" use:enhance={reactivateEnhance}>
      <input type="hidden" name="userId" value={row.id} />
      <Button class="min-h-11" size="sm" type="submit" variant="ghost">
        Reactivate
      </Button>
    </form>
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

  {#if data.rows.length === 0}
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
        {rows.length} {rows.length === 1 ? "account" : "accounts"}
      </p>
    </div>

    <DataTable
      rows={rows}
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

    {#if rows.length > pageSize}
      <DataTablePagination
        bind:page
        bind:pageSize
        total={rows.length}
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

    {#if !data.setupLoaded}
      <EmptyState
        title="The access status did not load."
        description="Retry the screen. Do not reactivate an account on a guess."
      />
    {:else if data.blockedStaff.length === 0}
      <EmptyState
        title="No access exception waits."
        description="Every staff account can sign in, or its work waits on nobody."
      />
    {:else}
      <ul aria-label="Staff with an access exception" class="grid gap-3">
        {#each data.blockedStaff as row (row.userId)}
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
                <form
                  action="?/reactivate"
                  method="post"
                  use:enhance={reactivateEnhance}
                >
                  <input type="hidden" name="userId" value={row.userId} />
                  <Button type="submit" variant="outline">
                    Reactivate {row.name}
                  </Button>
                </form>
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
    bind:this={undoForm}
    action="?/deactivate"
    method="post"
    use:enhance={undoEnhance}
  >
    <input type="hidden" name="userId" value={undoRow?.id ?? ""} />
    <input type="hidden" name="reason" value={undoReason} />
  </form>
</div>
