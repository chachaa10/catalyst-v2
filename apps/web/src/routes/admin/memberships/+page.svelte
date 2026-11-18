<script lang="ts">
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import type { MembershipRow } from "@catalyst-v2/core/organizations";

  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    FilterBar,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { formatCount, formatDate, formatStatus } from "#lib/admin/format.ts";

  import type { MembershipDecisionOption } from "./schema.js";
  import { decideMembershipSchema, membershipDecisionOptions } from "./schema.js";
  import { membershipTone } from "./status-tone.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const superform = untrack(() =>
    superForm(data.decideForm, {
      validators: zod4Client(decideMembershipSchema),
    })
  );
  const { form: formData, enhance, message, submit } = superform;

  let dialogOpen = $state(false);
  let pending = $state<{
    membership: MembershipRow;
    option: MembershipDecisionOption;
  } | null>(null);

  const filtered = $derived(Boolean(data.search) || Boolean(data.status));

  const activeFilters = $derived(
    [data.search, data.status].filter(Boolean).length
  );

  const optionsFor = (membership: MembershipRow): MembershipDecisionOption[] =>
    data.canDecide ? membershipDecisionOptions(membership.status) : [];

  const openDialog = (
    membership: MembershipRow,
    option: MembershipDecisionOption
  ) => {
    pending = { membership, option };
    dialogOpen = true;
  };

  const confirmDecision = (reason: string) => {
    if (!pending) {
      return;
    }
    $formData.membershipId = pending.membership.id;
    $formData.decision = pending.option.decision;
    $formData.reason = reason;
    submit();
  };

  const columns = $derived<DataTableColumn<MembershipRow>[]>([
    { cell: employerCell, header: "Employer", key: "employer" },
    { cell: companyCell, header: "Company", key: "company" },
    { cell: statusCell, header: "Status", key: "status" },
    { cell: requestedCell, header: "Requested", key: "requested" },
    { align: "right", cell: actionCell, header: "Decision", key: "decision" },
  ]);
</script>

{#snippet employerCell(membership: MembershipRow)}
  <div class="min-w-0">
    <p class="truncate text-sm font-semibold text-foreground">
      {membership.userName}
    </p>
    <p class="truncate font-mono text-[12px] text-muted-foreground">
      {membership.userId}
    </p>
  </div>
{/snippet}

{#snippet companyCell(membership: MembershipRow)}
  <span class="text-sm text-foreground">{membership.companyName}</span>
{/snippet}

{#snippet statusCell(membership: MembershipRow)}
  <StatusBadge
    label={formatStatus(membership.status)}
    tone={membershipTone(membership.status)}
  />
{/snippet}

{#snippet requestedCell(membership: MembershipRow)}
  <div class="text-sm text-muted-foreground">
    <p>Asked {formatDate(membership.requestedAt)}</p>
    {#if membership.decidedAt}
      <p>Decided {formatDate(membership.decidedAt)}</p>
    {/if}
  </div>
{/snippet}

{#snippet actionCell(membership: MembershipRow)}
  {@const options = optionsFor(membership)}
  {#if options.length === 0}
    <span class="text-[13px] text-muted-foreground">No decision</span>
  {:else}
    <div class="flex flex-wrap justify-end gap-2">
      {#each options as option (option.decision)}
        <Button
          onclick={() => openDialog(membership, option)}
          size="sm"
          variant={option.danger ? "outline" : "default"}
        >
          {option.label}
        </Button>
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet mobileCard(membership: MembershipRow)}
  <div class="grid gap-3">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold text-foreground">
          {membership.userName}
        </p>
        <p class="truncate text-[13px] text-muted-foreground">
          {membership.companyName}
        </p>
      </div>
      <StatusBadge
        label={formatStatus(membership.status)}
        tone={membershipTone(membership.status)}
      />
    </div>
    <p class="text-[13px] text-muted-foreground">
      Asked {formatDate(membership.requestedAt)}
    </p>
    {#if membership.reason}
      <p class="text-[13px] leading-5 text-muted-foreground">
        {membership.reason}
      </p>
    {/if}
    <div class="flex flex-wrap gap-2">
      {#each optionsFor(membership) as option (option.decision)}
        <Button
          onclick={() => openDialog(membership, option)}
          size="sm"
          variant={option.danger ? "outline" : "default"}
        >
          {option.label}
        </Button>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={filtered
      ? "No membership matches these filters. Clear the filters to see every membership."
      : "Memberships appear here after an employer asks for company access."}
    title={filtered ? "No membership matches these filters." : "No request waits."}
  />
{/snippet}

<div class="space-y-6">
  <PageHeader
    description="Review the employer requests for company access and decide each one."
    title="Memberships"
  />

  <p class="sr-only" role="status">{form?.announce ?? ""}</p>

  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="membership-search">Search</Label>
          <Input
            class="w-64"
            id="membership-search"
            name="search"
            placeholder="Employer or company"
            type="search"
            value={data.search}
          />
        </div>
        <div class="grid gap-1.5">
          <Label for="membership-status">Status</Label>
          <NativeSelect
            class="w-44"
            id="membership-status"
            name="status"
            value={data.status}
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="revoked">Revoked</option>
          </NativeSelect>
        </div>
        <Button size="sm" type="submit" variant="outline">Apply</Button>
      </form>
    {/snippet}
  </FilterBar>

  <form action="?/decide" method="post" use:enhance>
    <input type="hidden" name="membershipId" bind:value={$formData.membershipId} />
    <input type="hidden" name="decision" bind:value={$formData.decision} />
    <input type="hidden" name="reason" bind:value={$formData.reason} />
    <DataTable
      columns={columns}
      empty={emptyState}
      getRowId={(membership) => membership.id}
      mobileCard={mobileCard}
      rows={data.memberships}
    />
  </form>

  <p class="text-[13px] text-muted-foreground">
    {formatCount(data.memberships.length, "membership")}
  </p>
</div>

<ConfirmDialog
  bind:open={dialogOpen}
  confirmLabel={pending?.option.label ?? "Confirm"}
  danger={pending?.option.danger}
  description={pending?.option.reason === "required"
    ? "Write the reason. The employer sees the reason."
    : "The membership changes to approved and the employer is told."}
  onConfirm={confirmDecision}
  reason={pending?.option.reason ?? "none"}
  title={`${pending?.option.label ?? "Decide"} this membership?`}
/>
