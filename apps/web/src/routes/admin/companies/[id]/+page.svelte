<script lang="ts">
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import {
    Banner,
    ConfirmDialog,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";

  import { companyTone } from "../status-tone.js";
  import type { DecisionOption } from "./schema.js";
  import { companyDecisionFormSchema } from "./schema.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const company = $derived(data.company);
  const options = $derived(data.decisionOptions);
  const superform = untrack(() =>
    superForm(data.decideForm, {
      validators: zod4Client(companyDecisionFormSchema),
    })
  );
  const { form: formData, enhance, message, submit } = superform;

  let dialogOpen = $state(false);
  let pending = $state<DecisionOption | null>(null);

  /** The dialog text names what the decision does before the admin confirms. */
  const dialogText: Record<string, string> = {
    approve: "The company account changes to approved and the employer is told.",
    reject: "Write the reason. The employer sees the reason.",
    reinstate: "Write the reason. The company works again and the employer is told.",
    suspend: "Write the reason. The company loses access and the employer is told.",
  };

  const openDialog = (option: DecisionOption) => {
    pending = option;
    dialogOpen = true;
  };

  const confirmDecision = (reason: string) => {
    if (!pending) {
      return;
    }
    $formData.decision = pending.decision;
    $formData.reason = reason;
    submit();
  };
</script>

<div class="space-y-6">
  <PageHeader
    description={company.industry}
    title={company.name}
  >
    {#snippet actions()}
      <Button href="/admin/companies" variant="outline">Back to companies</Button>
    {/snippet}
  </PageHeader>

  <p class="sr-only" role="status">{form?.announce ?? ""}</p>

  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <SummaryCard
      hint="Current account state"
      label="Status"
      tone={companyTone(company.status)}
      value={formatStatus(company.status)}
    />
    <SummaryCard hint="Employer accounts" label="Members" value={company.members} />
    <SummaryCard
      hint="Live placements"
      label="Active placements"
      value={company.activePlacements}
    />
    <SummaryCard hint="Open postings" label="Postings" value={company.postings} />
  </div>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
    <div class="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Company record</CardTitle>
        </CardHeader>
        <CardContent class="space-y-3">
          {#if company.description}
            <p class="max-w-[70ch] text-sm leading-6 text-muted-foreground">
              {company.description}
            </p>
          {/if}

          <dl class="divide-y divide-border text-sm">
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Accreditation</dt>
              <dd class="text-right font-medium">
                {company.accreditation
                  ? formatStatus(company.accreditation)
                  : "Not set"}
              </dd>
            </div>
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">MOA</dt>
              <dd class="text-right font-medium">
                {company.moaEndsAt
                  ? `Ends ${formatDate(company.moaEndsAt)}`
                  : "No MOA"}
              </dd>
            </div>
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Contact</dt>
              <dd class="text-right font-medium">{company.contactName}</dd>
            </div>
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Email</dt>
              <dd class="text-right">
                <a
                  class="font-medium text-primary underline-offset-4 hover:underline"
                  href={`mailto:${company.contactEmail}`}
                >
                  {company.contactEmail}
                </a>
              </dd>
            </div>
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Address</dt>
              <dd class="max-w-[40ch] text-right font-medium">{company.address}</dd>
            </div>
            {#if company.website}
              <div class="flex justify-between gap-4 py-3">
                <dt class="text-muted-foreground">Website</dt>
                <dd class="text-right">
                  <a
                    class="font-medium break-all text-primary underline-offset-4 hover:underline"
                    href={company.website}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {company.website}
                  </a>
                </dd>
              </div>
            {/if}
          </dl>
        </CardContent>
      </Card>

      {#if company.rejectionReason || company.suspensionReason}
        <Card>
          <CardHeader>
            <CardTitle>Decision notes</CardTitle>
          </CardHeader>
          <CardContent class="space-y-4">
            {#if company.rejectionReason}
              <div>
                <p class="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Rejection reason
                </p>
                <p class="mt-1 text-sm leading-6">{company.rejectionReason}</p>
              </div>
            {/if}
            {#if company.suspensionReason}
              <div>
                <p class="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Suspension reason
                </p>
                <p class="mt-1 text-sm leading-6">{company.suspensionReason}</p>
              </div>
            {/if}
          </CardContent>
        </Card>
      {/if}

      <Card>
        <CardHeader>
          <CardTitle>Audit trail</CardTitle>
        </CardHeader>
        <CardContent>
          {#if data.audit.length === 0}
            <p class="text-sm text-muted-foreground">No audit rows yet.</p>
          {:else}
            <ul class="divide-y divide-border text-sm">
              {#each data.audit as row (row.id)}
                <li class="grid gap-1 py-3">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <span class="font-medium">{row.action}</span>
                    <span class="text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                    </span>
                  </div>
                  <p class="text-[13px] text-muted-foreground">
                    {row.actorName ?? "The system"}
                    {` / ${formatStatus(row.outcome)}`}
                  </p>
                  {#if row.reason}
                    <p class="text-[13px] leading-5 text-muted-foreground">
                      {row.reason}
                    </p>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </CardContent>
      </Card>
    </div>

    <div class="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Decision</CardTitle>
        </CardHeader>
        <CardContent class="space-y-4">
          <StatusBadge
            label={formatStatus(company.status)}
            tone={companyTone(company.status)}
          />

          {#if options.length === 0}
            <p class="text-sm leading-6 text-muted-foreground">
              {company.status === "rejected"
                ? "The employer resubmits the company. The account returns to pending."
                : "This company status allows no decision."}
            </p>
          {:else}
            <form action="?/decide" method="post" use:enhance class="flex flex-wrap gap-2">
              <input type="hidden" name="decision" bind:value={$formData.decision} />
              <input type="hidden" name="reason" bind:value={$formData.reason} />
              {#each options as option (option.decision)}
                <Button
                  variant={option.reason === "required" ? "destructive" : "default"}
                  size="sm"
                  onclick={() => openDialog(option)}
                >
                  {option.label}
                </Button>
              {/each}
            </form>
          {/if}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Related records</CardTitle>
        </CardHeader>
        <CardContent class="space-y-3 text-sm">
          <a
            class="block font-semibold text-primary underline-offset-4 hover:underline"
            href={`/admin/memberships?search=${encodeURIComponent(company.name)}`}
          >
            Open memberships
          </a>
          <a
            class="block font-semibold text-primary underline-offset-4 hover:underline"
            href={`/admin/verification?search=${encodeURIComponent(company.name)}`}
          >
            Open verification cases
          </a>
          <a
            class="block font-semibold text-primary underline-offset-4 hover:underline"
            href={`/admin/placements?search=${encodeURIComponent(company.name)}`}
          >
            Open placements
          </a>
        </CardContent>
      </Card>
    </div>
  </div>
</div>

<ConfirmDialog
  bind:open={dialogOpen}
  confirmLabel={pending?.label ?? "Confirm"}
  danger={pending?.reason === "required"}
  description={dialogText[pending?.decision ?? ""] ??
    "The company account changes state."}
  onConfirm={confirmDecision}
  reason={pending?.reason ?? "none"}
  title={`${pending?.label ?? "Decide"} this company?`}
/>
