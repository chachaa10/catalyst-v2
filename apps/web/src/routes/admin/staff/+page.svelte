<script lang="ts">
  import type { StaffAccount, StaffRole } from "@catalyst-v2/core/identity"
  import { staffRoles } from "@catalyst-v2/core/identity"
  import type { StatusTone, DataTableColumn } from "#lib/components/app/index.js"
  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    FilterBar,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import { feedback, fill } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  let roleFilter = $state<"all" | StaffRole>("all")
  let target = $state<StaffAccount | null>(null)
  let deactivateOpen = $state(false)
  let reactivateOpen = $state(false)

  const roleOptions = ["all", ...staffRoles] as const
  const rowKey = (row: StaffAccount) => `${row.id}-${row.role}`

  const rows = $derived(
    roleFilter === "all"
      ? data.rows
      : data.rows.filter((row) => row.role === roleFilter)
  )

  const roleLabel = (role: string) => role.charAt(0).toUpperCase() + role.slice(1)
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

  const message = $derived.by(() => {
    if (!form) {
      return null
    }
    if (!form.ok) {
      return fill(feedback.deactivateAccount.failure, {
        reason: form.message,
      })
    }
    if (form.action === "reactivate") {
      return "The account is active again. The person can sign in."
    }
    return feedback.deactivateAccount.success
  })

  const announcement = $derived.by(() => {
    if (!form) {
      return `${rows.length} accounts match.`
    }
    if (form.action === "reactivate") {
      return "Account reactivated."
    }
    return feedback.deactivateAccount.announce
  })

  const openDeactivate = (row: StaffAccount) => {
    target = row
    deactivateOpen = true
  }

  const openReactivate = (row: StaffAccount) => {
    target = row
    reactivateOpen = true
  }

  const submit = (verb: "deactivate" | "reactivate", value?: string) => {
    if (!target) {
      return
    }
    const element = document.querySelector(`#${verb}-${rowKey(target)}`)
    if (!(element instanceof HTMLFormElement)) {
      return
    }
    const field = element.querySelector<HTMLInputElement>('input[name="reason"]')
    if (field && value !== undefined) {
      field.value = value
    }
    element.requestSubmit()
  }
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
      <label class="flex items-center gap-2 text-sm">
        <span class="text-muted-foreground">Role</span>
        <NativeSelect
          aria-label="Filter by role"
          bind:value={roleFilter}
          class="w-40"
        >
          {#each roleOptions as role (role)}
            <option value={role}>
              {role === "all" ? "All roles" : roleLabel(role)}
            </option>
          {/each}
        </NativeSelect>
      </label>
    </FilterBar>

    <DataTable
      rows={rows}
      columns={[
        { key: "name", header: "Name", cell: nameCell },
        { key: "role", header: "Role", cell: roleCell },
        { key: "scope", header: "Scope", cell: scopeCell },
        { key: "state", header: "State", cell: stateCell },
        { key: "actions", header: "Action", cell: actionCell },
      ] satisfies DataTableColumn<StaffAccount>[]}
      getRowId={rowKey}
      mobileCard={mobileCard}
      empty={emptyState}
    />
  {/if}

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
      submit("deactivate", value)
    }}
  />

  <ConfirmDialog
    bind:open={reactivateOpen}
    title="Reactivate this account?"
    description="The person can sign in again with the same email."
    confirmLabel="Reactivate account"
    reason="none"
    onConfirm={() => {
      submit("reactivate")
    }}
  />
</div>
