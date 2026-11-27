<script lang="ts">
  import type { StaffAccount, StaffRole } from "@catalyst-v2/core/identity"
  import { staffRoleSchema } from "@catalyst-v2/core/identity/contract"
  import type { StatusTone, DataTableColumn } from "#lib/components/app/index.js"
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
  import { Button } from "#lib/components/ui/button/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  let roleFilter = $state<"all" | StaffRole>("all")
  let target = $state<StaffAccount | null>(null)
  let deactivateOpen = $state(false)
  let reactivateOpen = $state(false)
  let reactivateForm = $state("")
  let reactivateName = $state("")

  const roleLabel = (role: string) => role.charAt(0).toUpperCase() + role.slice(1)

  const roleOptions = ["all", ...staffRoleSchema.options] as const
  const roleChoices = $derived(
    roleOptions.map((role) => ({
      label: role === "all" ? "All roles" : roleLabel(role),
      value: role,
    }))
  )
  const rowKey = (row: StaffAccount) => `${row.id}-${row.role}`

  const rows = $derived(
    roleFilter === "all"
      ? data.rows
      : data.rows.filter((row) => row.role === roleFilter)
  )

  const stateLabel = (state: string) =>
    state.charAt(0).toUpperCase() + state.slice(1)

  const stateTone = (state: string): StatusTone => {
    if (state === "active") {
      return "success"
    }
    if (state === "invited") {
      return "attention"
    }
    return "danger"
  }

  const scopeLabel = (row: StaffAccount) =>
    row.scopeType ? roleLabel(row.scopeType) : "Not set"

  const message = $derived(form?.message ?? null)

  const announcement = $derived(form?.announce ?? `${rows.length} accounts match.`)

  const openDeactivate = (row: StaffAccount) => {
    target = row
    deactivateOpen = true
  }

  const openReactivate = (row: StaffAccount) => {
    reactivateForm = `reactivate-${rowKey(row)}`
    reactivateName = row.name
    reactivateOpen = true
  }

  const submitForm = (formId: string, value?: string) => {
    const element = document.querySelector(`#${formId}`)
    if (!(element instanceof HTMLFormElement)) {
      return
    }
    const field = element.querySelector<HTMLInputElement>('input[name="reason"]')
    if (field && value !== undefined) {
      field.value = value
    }
    element.requestSubmit()
  }

  const submitDeactivate = (value?: string) => {
    if (!target) {
      return
    }
    submitForm(`deactivate-${rowKey(target)}`, value)
  }

  const submitReactivate = () => {
    submitForm(reactivateForm)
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
        id={`deactivate-${rowKey(row)}`}
        method="post"
        action="?/deactivate"
      >
        <input type="hidden" name="userId" value={row.id} />
        <input type="hidden" name="reason" value="" />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onclick={() => openDeactivate(row)}
        >
          Deactivate
        </Button>
      </form>
    {/if}
  {:else if data.canReactivate}
    <form id={`reactivate-${rowKey(row)}`} method="post" action="?/reactivate">
      <input type="hidden" name="userId" value={row.id} />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onclick={() => openReactivate(row)}
      >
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
        <Button href="/admin/staff/invite">Invite a staff account</Button>
      {/if}
    {/snippet}
  </PageHeader>

  {#if message}
    <Banner tone={form?.ok ? "success" : "error"} description={message} />
  {/if}

  <p role="status" class="sr-only">{announcement}</p>

  {#if data.rows.length === 0}
    <EmptyState
      title="No staff account yet. Invite one."
      description="The invitation sends one link that expires in 48 hours."
    >
      {#snippet action()}
        {#if data.canInvite}
          <Button href="/admin/staff/invite">Invite a staff account</Button>
        {/if}
      {/snippet}
    </EmptyState>
  {:else}
    <FilterBar
      activeCount={roleFilter === "all" ? 0 : 1}
      onClear={() => {
        roleFilter = "all"
      }}
    >
      <div class="grid gap-1.5">
        <Label for="staff-role">Role</Label>
        <FilterSelect
          class="w-40"
          id="staff-role"
          options={roleChoices}
          value={roleFilter}
          onValueChange={(next: string) =>
            (roleFilter = next as "all" | StaffRole)}
        />
      </div>
    </FilterBar>

    <DataTable
      rows={rows}
      columns={[
        { key: "name", header: "Name", cell: nameCell, sortable: true },
        { key: "role", header: "Role", cell: roleCell, sortable: true },
        { key: "scope", header: "Scope", cell: scopeCell },
        { key: "state", header: "State", cell: stateCell, sortable: true, filterable: true, filterLabel: stateLabel },
        { key: "actions", header: "Action", cell: actionCell },
      ] satisfies DataTableColumn<StaffAccount>[]}
      getRowId={rowKey}
      mobileCard={mobileCard}
      empty={emptyState}
    />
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
                  id={`reactivate-access-${row.userId}`}
                  method="post"
                  action="?/reactivate"
                >
                  <input type="hidden" name="userId" value={row.userId} />
                  <Button
                    type="button"
                    variant="outline"
                    onclick={() => {
                      reactivateForm = `reactivate-access-${row.userId}`
                      reactivateName = row.name
                      reactivateOpen = true
                    }}
                  >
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

  <ConfirmDialog
    bind:open={deactivateOpen}
    title="Deactivate this account?"
    description="The person cannot sign in. The reason stays on the audit row."
    confirmLabel="Deactivate account"
    danger
    reason="required"
    reasonLabel="Reason"
    reasonPlaceholder="Enter the reason. Use 10 characters or more."
    onConfirm={(value) => {
      submitDeactivate(value)
    }}
  />

  <ConfirmDialog
    bind:open={reactivateOpen}
    title={`Reactivate ${reactivateName || "this account"}?`}
    description="The person can sign in again with the same email. The records stay with the same owner. The Admin makes no adviser or auditor decision."
    confirmLabel="Reactivate account"
    reason="none"
    onConfirm={submitReactivate}
  />
</div>
