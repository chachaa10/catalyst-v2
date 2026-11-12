<script lang="ts">
  import Button from "#lib/ui/button.svelte";
  import { textareaClass } from "#lib/ui/controls.ts";
  import Notice from "#lib/ui/notice.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
  import StatusDot from "#lib/ui/status-dot.svelte";
  import SummaryBand from "#lib/ui/summary-band.svelte";
  import {
    formatDate,
    formatDateTime,
    formatStatus,
    statusTone,
  } from "#lib/admin/format.ts";

  const { data, form } = $props();

  const verificationCase = $derived(data.caseRow);
  const canReopen = $derived(verificationCase.status === "rejected");
  const summaryItems = $derived([
    {
      label: "Reopened",
      value: formatDate(verificationCase.reopenedAt),
    },
    { label: "Program", value: verificationCase.programCode.toUpperCase() },
    { label: "Term", value: verificationCase.termCode },
    { label: "Decision date", value: formatDate(verificationCase.decisionDate) },
  ]);
</script>

<div class="space-y-8">
  <PageHeader
    icon="badge-check"
    accent="blue"
    title={verificationCase.companyName}
    description="{verificationCase.programCode.toUpperCase()} / {verificationCase.termCode}"
  >
    <Button href="/admin/verification" variant="secondary">Back to cases</Button>
  </PageHeader>

  <div class="flex items-center gap-3">
    <StatusDot
      label={formatStatus(verificationCase.status)}
      tone={statusTone(verificationCase.status)}
    />
    <span class="text-sm text-lcc-stone">Case {verificationCase.id}</span>
  </div>

  {#if form?.success === true}
    <Notice tone="success">The case is reopened. The decision is cleared.</Notice>
  {/if}
  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  <SummaryBand items={summaryItems} />

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
    <div class="space-y-6">
      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Case details</h2>
        <dl class="mt-5 divide-y divide-lcc-line text-sm">
          <div class="flex items-center justify-between gap-4 py-3">
            <dt class="text-lcc-stone">Company</dt>
            <dd>
              <a
                class="font-semibold text-lcc-cobalt-deep underline underline-offset-4"
                href="/admin/companies/{verificationCase.companyId}"
              >
                {verificationCase.companyName}
              </a>
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 py-3">
            <dt class="text-lcc-stone">Auditor account</dt>
            <dd class="font-mono text-xs text-lcc-stone">{verificationCase.auditorId ?? "Not assigned"}</dd>
          </div>
          <div class="flex items-center justify-between gap-4 py-3">
            <dt class="text-lcc-stone">Decision date</dt>
            <dd>{formatDateTime(verificationCase.decisionDate)}</dd>
          </div>
          {#if verificationCase.reopenedAt}
            <div class="flex items-center justify-between gap-4 py-3">
              <dt class="text-lcc-stone">Reopened</dt>
              <dd>{formatDateTime(verificationCase.reopenedAt)}</dd>
            </div>
            <div class="flex items-center justify-between gap-4 py-3">
              <dt class="text-lcc-stone">Reopened by</dt>
              <dd class="font-mono text-xs text-lcc-stone">{verificationCase.reopenedById ?? "Unknown"}</dd>
            </div>
          {/if}
        </dl>
      </Panel>

      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Decision record</h2>
        {#if verificationCase.decisionReason}
          <p class="mt-4 max-w-[70ch] text-sm leading-6 text-lcc-stone">
            {verificationCase.decisionReason}
          </p>
        {:else}
          <p class="mt-4 max-w-[70ch] text-sm leading-6 text-lcc-stone">
            No decision reason is recorded.
          </p>
        {/if}
      </Panel>
    </div>

    <div class="space-y-6">
      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Reopen case</h2>
        {#if canReopen}
          <p class="mt-2 max-w-[46ch] text-sm leading-6 text-lcc-stone">
            Reopening clears the decision and returns the case to the auditor.
          </p>
          <form method="post" action="?/reopen" class="mt-5 space-y-4">
            <label class="block">
              <span class="mb-1.5 block text-sm font-semibold">Reason</span>
              <textarea
                class={textareaClass}
                name="reason"
                required
                maxlength="500"
                placeholder="Explain why the case is reopened"
              ></textarea>
            </label>
            <Button type="submit" variant="danger">Reopen case</Button>
          </form>
        {:else}
          <p class="mt-2 max-w-[46ch] text-sm leading-6 text-lcc-stone">
            Only a rejected case can be reopened. The case is {formatStatus(
              verificationCase.status,
            ).toLowerCase()}.
          </p>
        {/if}
      </Panel>

      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Related records</h2>
        <div class="mt-4 space-y-3 text-sm">
          <a
            class="flex items-center justify-between gap-3 text-lcc-cobalt-deep underline underline-offset-4"
            href="/admin/companies/{verificationCase.companyId}"
          >
            Open the company
            <span aria-hidden="true">-&gt;</span>
          </a>
          <a
            class="flex items-center justify-between gap-3 text-lcc-cobalt-deep underline underline-offset-4"
            href="/admin/verification"
          >
            All verification cases
            <span aria-hidden="true">-&gt;</span>
          </a>
        </div>
      </Panel>
    </div>
  </div>
</div>
