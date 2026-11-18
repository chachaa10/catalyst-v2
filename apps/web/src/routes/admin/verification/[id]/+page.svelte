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
  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { formatCount, formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import { caseTone } from "../status-tone.js";
  import { assignAuditorSchema, reopenCaseSchema } from "./schema.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const caseRow = $derived(data.caseRow);
  const canAssignNow = $derived(caseRow.status === "submitted");

  /** A reassign picks a new account, so the current auditor leaves the list. */
  const auditorChoices = $derived(
    data.auditors.filter((auditor) => auditor.id !== caseRow.auditorId)
  );

  const assignSuperform = untrack(() =>
    superForm(data.assignForm, {
      id: "assign",
      validators: zod4Client(assignAuditorSchema),
    })
  );
  const reopenSuperform = untrack(() =>
    superForm(data.reopenForm, {
      id: "reopen",
      validators: zod4Client(reopenCaseSchema),
    })
  );

  const {
    form: assignData,
    enhance: assignEnhance,
    errors: assignErrors,
    message: assignMessage,
    submit: assignSubmit,
  } = assignSuperform;
  const {
    form: reopenData,
    enhance: reopenEnhance,
    message: reopenMessage,
    submit: reopenSubmit,
  } = reopenSuperform;

  let assignOpen = $state(false);
  let reopenOpen = $state(false);

  const confirmAssign = (reason: string) => {
    $assignData.mode = caseRow.auditorId ? "reassign" : "assign";
    $assignData.reason = reason;
    assignSubmit();
  };

  const confirmReopen = (reason: string) => {
    $reopenData.reason = reason;
    reopenSubmit();
  };
</script>

<div class="space-y-6">
  <PageHeader
    description={`${caseRow.programCode.toUpperCase()} / ${caseRow.termCode.toUpperCase()}`}
    title={caseRow.companyName}
  >
    {#snippet actions()}
      <Button href="/admin/verification" variant="outline">Back to cases</Button>
    {/snippet}
  </PageHeader>

  <p class="sr-only" role="status">{form?.announce ?? ""}</p>

  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  {#if $assignMessage}
    <Banner description={$assignMessage} tone="error" />
  {/if}

  {#if $reopenMessage}
    <Banner description={$reopenMessage} tone="error" />
  {/if}

  <div class="flex flex-wrap items-center gap-3">
    <StatusBadge
      label={formatStatus(caseRow.status)}
      tone={caseTone(caseRow.status)}
    />
    <span class="text-[13px] text-muted-foreground">
      The case waits {formatCount(caseRow.ageDays, "day")}.
    </span>
  </div>

  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <SummaryCard
      hint="The account that decides the case"
      label="Auditor"
      value={caseRow.auditorName ?? "Not assigned"}
    />
    <SummaryCard
      hint="The employer sent the case"
      label="Submitted"
      value={formatDate(caseRow.submittedAt)}
    />
    <SummaryCard
      hint="The auditor decided"
      label="Decision"
      value={formatDate(caseRow.decisionDate)}
    />
    <SummaryCard
      hint="Whole days since the submit"
      label="Age"
      value={formatCount(caseRow.ageDays, "day")}
    />
  </div>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
    <div class="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Case record</CardTitle>
        </CardHeader>
        <CardContent>
          <dl class="divide-y divide-border text-sm">
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Company</dt>
              <dd>
                <a
                  class="font-medium text-primary underline-offset-4 hover:underline"
                  href={`/admin/companies/${caseRow.companyId}`}
                >
                  {caseRow.companyName}
                </a>
              </dd>
            </div>
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Program</dt>
              <dd class="font-medium uppercase">{caseRow.programCode}</dd>
            </div>
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Term</dt>
              <dd class="font-medium uppercase">{caseRow.termCode}</dd>
            </div>
            <div class="flex justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Auditor account</dt>
              <dd class="text-right font-medium">
                {caseRow.auditorName ?? "Not assigned"}
              </dd>
            </div>
            {#if caseRow.reopenedAt}
              <div class="flex justify-between gap-4 py-3">
                <dt class="text-muted-foreground">Reopened</dt>
                <dd class="text-right font-medium">
                  {formatDateTime(caseRow.reopenedAt)}
                </dd>
              </div>
            {/if}
          </dl>

          <div class="mt-4 border-t border-border pt-4">
            <p class="text-[13px] font-semibold text-foreground">
              Decision record
            </p>
            <p class="mt-1 max-w-[70ch] text-sm leading-6 text-muted-foreground">
              {caseRow.decisionReason ??
                "The auditor left no decision reason."}
            </p>
          </div>
        </CardContent>
      </Card>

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
                    {row.actorRole ? ` / ${formatStatus(row.actorRole)}` : ""}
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
          <CardTitle>Auditor</CardTitle>
        </CardHeader>
        <CardContent class="space-y-4">
          {#if !data.canAssign}
            <p class="text-sm leading-6 text-muted-foreground">
              Your role cannot assign a case.
            </p>
          {:else if !canAssignNow}
            <p class="text-sm leading-6 text-muted-foreground">
              An auditor is assigned only while the case is submitted. This case
              is {formatStatus(caseRow.status).toLowerCase()}.
            </p>
          {:else}
            <p class="text-sm leading-6 text-muted-foreground">
              {caseRow.auditorName
                ? "One auditor holds the case. A reassign needs a reason and the old auditor loses access."
                : "One auditor decides the case."}
            </p>

            <form action="?/assign" method="post" use:assignEnhance class="space-y-4">
              <input type="hidden" name="mode" bind:value={$assignData.mode} />
              <input type="hidden" name="reason" bind:value={$assignData.reason} />
              <Field.Field
                data-invalid={$assignErrors.auditorId ? true : undefined}
              >
                <Field.Label for="auditorId">Auditor account</Field.Label>
                <NativeSelect
                  aria-invalid={$assignErrors.auditorId ? true : undefined}
                  bind:value={$assignData.auditorId}
                  id="auditorId"
                  name="auditorId"
                >
                  <option value="">Choose an auditor</option>
                  {#each auditorChoices as auditor (auditor.id)}
                    <option value={auditor.id}>{auditor.name}</option>
                  {/each}
                </NativeSelect>
                <Field.Error errors={fieldErrors($assignErrors.auditorId)} />
              </Field.Field>

              {#if auditorChoices.length === 0}
                <p class="text-[13px] leading-5 text-muted-foreground">
                  No active auditor account exists. Create one on the staff
                  screen.
                </p>
              {:else}
                <Button
                  disabled={!$assignData.auditorId}
                  onclick={() => (assignOpen = true)}
                  size="sm"
                  variant={caseRow.auditorId ? "outline" : "default"}
                >
                  {caseRow.auditorId ? "Reassign auditor" : "Assign auditor"}
                </Button>
              {/if}
            </form>
          {/if}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reopen case</CardTitle>
        </CardHeader>
        <CardContent class="space-y-4">
          {#if data.canReopen && caseRow.status === "rejected"}
            <p class="text-sm leading-6 text-muted-foreground">
              Reopening returns the case to submitted and the auditor decides
              again. The reason is kept.
            </p>

            <form action="?/reopen" method="post" use:reopenEnhance>
              <input type="hidden" name="reason" bind:value={$reopenData.reason} />
              <Button
                onclick={() => (reopenOpen = true)}
                size="sm"
                variant="outline"
              >
                Reopen case
              </Button>
            </form>
          {:else}
            <p class="text-sm leading-6 text-muted-foreground">
              A case is reopened only after a rejection. This case is
              {formatStatus(caseRow.status).toLowerCase()}.
            </p>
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
            href={`/admin/companies/${caseRow.companyId}`}
          >
            Open the company
          </a>
          <a
            class="block font-semibold text-primary underline-offset-4 hover:underline"
            href={`/admin/memberships?search=${encodeURIComponent(caseRow.companyName)}`}
          >
            Open memberships
          </a>
          <a
            class="block font-semibold text-primary underline-offset-4 hover:underline"
            href="/admin/verification"
          >
            All verification cases
          </a>
        </CardContent>
      </Card>
    </div>
  </div>
</div>

<ConfirmDialog
  bind:open={assignOpen}
  confirmLabel={caseRow.auditorId ? "Reassign" : "Assign"}
  description={caseRow.auditorId
    ? "Write the reason. The old auditor loses access and the new auditor is told."
    : "The auditor is told and gains access to the case."}
  onConfirm={confirmAssign}
  reason={caseRow.auditorId ? "required" : "none"}
  title={caseRow.auditorId ? "Reassign this case?" : "Assign this case?"}
/>

<ConfirmDialog
  bind:open={reopenOpen}
  confirmLabel="Reopen case"
  description="Write the reason. The case returns to submitted and the auditor decides again."
  onConfirm={confirmReopen}
  reason="required"
  reasonLabel="Reason"
  title="Reopen this case?"
/>
