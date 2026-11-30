<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { PageHeader, StatusBadge } from "#lib/components/app/index.js";
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { formatCount, formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import { caseTone } from "../status-tone.js";
  import { assignAuditorSchema, reopenCaseSchema } from "./schema.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const caseRow = $derived(data.caseRow);
  const canAssignNow = $derived(caseRow.status === "submitted");

  /** The mode follows the record, so the reason and the request always agree. */
  const assignMode = $derived(caseRow.auditorId ? "reassign" : "assign");

  /** A reassign picks a new account, so the current auditor leaves the list. */
  const auditorChoices = $derived(
    data.auditors.filter((auditor) => auditor.id !== caseRow.auditorId)
  );

  /** The guards hold an empty reason at the page, so the words stay in place. */
  let assignReasonError = $state("");
  let reopenReasonError = $state("");

  /** The page holds the new record, so each save answers next to its form. */
  let assignSaved = $state(false);
  let reopenSaved = $state(false);

  const clearAssignSaved = () => {
    assignSaved = false;
  };

  const clearReopenSaved = () => {
    reopenSaved = false;
  };

  /** A note clears after three seconds. An edit clears it sooner. */
  $effect(() => {
    if (!assignSaved) {
      return;
    }
    const timer = setTimeout(() => {
      assignSaved = false;
    }, 3000);
    return () => {
      clearTimeout(timer);
    };
  });

  $effect(() => {
    if (!reopenSaved) {
      return;
    }
    const timer = setTimeout(() => {
      reopenSaved = false;
    }, 3000);
    return () => {
      clearTimeout(timer);
    };
  });

  const assignSuperform = untrack(() =>
    superForm(data.assignForm, {
      id: "assign",
      onSubmit: ({ cancel, formData }) => {
        assignReasonError = "";
        if (
          formData.get("mode") === "reassign" &&
          String(formData.get("reason") ?? "").trim().length === 0
        ) {
          assignReasonError = "Enter a reason for the reassignment.";
          cancel();
        }
      },
      onUpdate: async ({ result }) => {
        if (result.type !== "success") {
          return;
        }
        assignSaved = true;
        await invalidateAll();
      },
      validationMethod: "onblur",
      validators: zod4Client(assignAuditorSchema),
    })
  );
  const reopenSuperform = untrack(() =>
    superForm(data.reopenForm, {
      id: "reopen",
      onSubmit: ({ cancel, formData }) => {
        reopenReasonError = "";
        if (String(formData.get("reason") ?? "").trim().length === 0) {
          reopenReasonError = "Enter a reason for reopening the case.";
          cancel();
        }
      },
      onUpdate: async ({ result }) => {
        if (result.type !== "success") {
          return;
        }
        reopenSaved = true;
        await invalidateAll();
      },
      validationMethod: "onblur",
      validators: zod4Client(reopenCaseSchema),
    })
  );

  const {
    form: assignData,
    enhance: assignEnhance,
    errors: assignErrors,
    message: assignMessage,
  } = assignSuperform;
  const {
    form: reopenData,
    enhance: reopenEnhance,
    errors: reopenErrors,
    message: reopenMessage,
  } = reopenSuperform;

  const assignFailure = $derived(
    withoutBracketHint(
      assignReasonError ||
        String($assignErrors.reason?.[0] ?? $assignMessage ?? "")
    )
  );
  const auditorErrorDescribedBy = $derived(
    [
      $assignErrors.auditorId ? "auditor-id-error" : "",
      assignFailure && !caseRow.auditorId ? "assign-error" : "",
    ]
      .filter((id) => id.length > 0)
      .join(" ") || undefined
  );
  const reopenFailure = $derived(
    withoutBracketHint(
      reopenReasonError || String($reopenErrors.reason?.[0] ?? $reopenMessage ?? "")
    )
  );
</script>

<svelte:head>
  <title>{caseRow.companyName} | Verification | Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader title={caseRow.companyName} description={`${caseRow.programCode.toUpperCase()} · ${caseRow.termCode.toUpperCase()}`}>
    {#snippet breadcrumb()}
      <Button class="min-h-11 w-fit -ml-3" href="/admin/verification" variant="ghost">
        <ArrowLeftIcon class="size-4" aria-hidden="true" />
        Back to cases
      </Button>
    {/snippet}
  </PageHeader>

  <dl class="grid grid-cols-2 gap-x-5 gap-y-4 border-y border-border bg-muted/40 px-4 py-4 sm:flex sm:flex-wrap sm:gap-x-8">
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Status</dt>
      <dd class="flex items-center"><StatusBadge label={formatStatus(caseRow.status)} tone={caseTone(caseRow.status)} /></dd>
    </div>
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Auditor</dt>
      <dd class="font-semibold tabular-nums wrap-anywhere">{caseRow.auditorName ?? "Not assigned"}</dd>
    </div>
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Submitted</dt>
      <dd class="font-semibold tabular-nums wrap-anywhere">{caseRow.submittedAt ? formatDate(caseRow.submittedAt) : "Not submitted"}</dd>
    </div>
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Decision date</dt>
      <dd class="font-semibold tabular-nums wrap-anywhere">{caseRow.decisionDate ? formatDate(caseRow.decisionDate) : "Not decided"}</dd>
    </div>
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Age</dt>
      <dd class="font-semibold tabular-nums wrap-anywhere">{formatCount(caseRow.ageDays, "day")}</dd>
    </div>
  </dl>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.62fr)]">
    <div class="min-w-0 space-y-6">
      <section aria-labelledby="case-record" class="min-w-0 first:border-t-0 border-t border-border pt-4">
        <h2 class="mb-3 text-xl leading-snug font-semibold" id="case-record">Case record</h2>
        <div class="min-w-0">
          <dl class="divide-y divide-border text-sm">
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">Company</dt>
              <dd>
                <a
                  class="font-medium text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  href={`/admin/companies/${caseRow.companyId}`}
                >
                  {caseRow.companyName}
                </a>
              </dd>
            </div>
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">Program</dt>
              <dd class="font-medium uppercase">{caseRow.programCode}</dd>
            </div>
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">Term</dt>
              <dd class="font-medium uppercase">{caseRow.termCode}</dd>
            </div>
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">Auditor account</dt>
              <dd class="wrap-anywhere font-medium">
                {caseRow.auditorName ?? "Not assigned"}
              </dd>
            </div>
            {#if caseRow.reopenedAt}
              <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
                <dt class="text-muted-foreground">Reopened</dt>
                <dd class="wrap-anywhere font-medium">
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
        </div>
      </section>

    </div>

    <div class="min-w-0 space-y-6">
      {#if (data.canAssign && canAssignNow) || assignFailure || assignSaved}
      <section aria-labelledby="assign-auditor" class="min-w-0 first:border-t-0 border-t border-border pt-4">
        <h2 class="mb-3 text-xl leading-snug font-semibold" id="assign-auditor">Auditor assignment</h2>
        <div class="space-y-4">
          {#if assignSaved}
            <p class="text-sm font-medium text-success-ink" role="status">Saved.</p>
          {/if}

          {#if !data.canAssign}
            <p class="text-sm leading-6 text-muted-foreground">
              Your role cannot assign a case.
            </p>
            <Field.Error errors={[{ message: assignFailure }]} />
          {:else if !canAssignNow}
            <p class="text-sm leading-6 text-muted-foreground">
              An auditor is assigned only while the case is submitted. This case
              is {formatStatus(caseRow.status).toLowerCase()}.
            </p>
            <Field.Error errors={[{ message: assignFailure }]} />
          {:else}
            <p class="text-sm leading-6 text-muted-foreground">
              {caseRow.auditorName
                ? "One auditor holds the case. A reassign needs a reason and the old auditor loses access."
                : "One auditor decides the case."}
            </p>

            <form action="?/assign" method="post" use:assignEnhance class="grid gap-4">
              <input type="hidden" name="mode" value={assignMode} />
              <Field.Field data-invalid={$assignErrors.auditorId ? true : undefined}>
                <Field.Label for="auditorId">Auditor account</Field.Label>
                <NativeSelect
                  aria-describedby={auditorErrorDescribedBy}
                  aria-invalid={$assignErrors.auditorId ? true : undefined}
                  bind:value={$assignData.auditorId}
                  class="w-full [&_select]:h-10"
                  id="auditorId"
                  name="auditorId"
                  onchange={clearAssignSaved}
                >
                  <NativeSelectOption value="">Choose an auditor</NativeSelectOption>
                  {#each auditorChoices as auditor (auditor.id)}
                    <NativeSelectOption value={auditor.id}>{auditor.name}</NativeSelectOption>
                  {/each}
                </NativeSelect>
                <Field.Error errors={fieldErrors($assignErrors.auditorId)} id="auditor-id-error" />
              </Field.Field>

              {#if caseRow.auditorId}
                <Field.Field data-invalid={assignFailure ? true : undefined}>
                  <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <Field.Label for="assign-reason">Reason</Field.Label>
                    <span class="text-[13px] tabular-nums text-muted-foreground" id="assign-reason-count">
                      {$assignData.reason.length}/500
                    </span>
                  </div>
                  <Textarea
                    aria-describedby={assignFailure
                      ? "assign-reason-hint assign-reason-count assign-error"
                      : "assign-reason-hint assign-reason-count"}
                    aria-invalid={assignFailure ? true : undefined}
                    aria-required="true"
                    bind:value={$assignData.reason}
                    id="assign-reason"
                    maxlength={500}
                    name="reason"
                    oninput={() => {
                      assignReasonError = "";
                      clearAssignSaved();
                    }}
                    placeholder="Say why the auditor changes."
                  />
                  <Field.Description id="assign-reason-hint">
                    Required. The old auditor loses access and the new auditor is told.
                  </Field.Description>
                  <Field.Error errors={[{ message: assignFailure }]} id="assign-error" />
                </Field.Field>
              {:else}
                <Field.Error errors={[{ message: assignFailure }]} id="assign-error" />
              {/if}

              {#if auditorChoices.length === 0}
                <p class="text-[13px] leading-5 text-muted-foreground">
                  No other active auditor is available. Add an auditor in the staff directory.
                </p>
              {:else}
                <div class="flex flex-wrap items-center gap-3">
                  <Button
                    class="min-h-11"
                    disabled={!$assignData.auditorId}
                    size="lg"
                    type="submit"
                  >
                    {caseRow.auditorId ? "Reassign auditor" : "Assign auditor"}
                  </Button>
                  {#if !$assignData.auditorId}
                    <p class="text-[13px] text-muted-foreground">
                      Choose an auditor to continue.
                    </p>
                  {/if}
                </div>
              {/if}
            </form>
          {/if}
        </div>
      </section>
      {/if}

      {#if (data.canReopen && caseRow.status === "rejected") || reopenFailure || reopenSaved}
      <section aria-labelledby="reopen-case" class="min-w-0 first:border-t-0 border-t border-border pt-4">
        <h2 class="mb-3 text-xl leading-snug font-semibold" id="reopen-case">Reopen case</h2>
        <div class="space-y-4">
          {#if reopenSaved}
            <p class="text-sm font-medium text-success-ink" role="status">Saved.</p>
          {/if}

          {#if data.canReopen && caseRow.status === "rejected"}
            <p class="text-sm leading-6 text-muted-foreground">
              Reopening returns the case to submitted and the auditor decides
              again. The reason is kept.
            </p>

            <form
              action="?/reopen"
              class="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
              method="post"
              use:reopenEnhance
            >
              <Field.Field data-invalid={reopenFailure ? true : undefined}>
                <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <Field.Label for="reopen-reason">Reason</Field.Label>
                  <span class="text-[13px] tabular-nums text-muted-foreground" id="reopen-reason-count">
                    {$reopenData.reason.length}/500
                  </span>
                </div>
                <Textarea
                  aria-describedby={reopenFailure
                    ? "reopen-reason-hint reopen-reason-count reopen-error"
                    : "reopen-reason-hint reopen-reason-count"}
                  aria-invalid={reopenFailure ? true : undefined}
                  aria-required="true"
                  bind:value={$reopenData.reason}
                  id="reopen-reason"
                  maxlength={500}
                  name="reason"
                  oninput={() => {
                    reopenReasonError = "";
                    clearReopenSaved();
                  }}
                  placeholder="Say why the case returns to the auditor."
                />
                <Field.Description id="reopen-reason-hint">
                  Required. The reason is kept on the case.
                </Field.Description>
                <Field.Error errors={[{ message: reopenFailure }]} id="reopen-error" />
              </Field.Field>

              <Button class="min-h-11 w-full sm:w-fit" size="lg" type="submit">
                Reopen case
              </Button>
            </form>
          {:else}
            <p class="text-sm leading-6 text-muted-foreground">
              {data.canReopen
                ? "You can reopen a case after an auditor rejects it."
                : "Your role cannot reopen this case."}
            </p>
            <Field.Error errors={[{ message: reopenFailure }]} />
          {/if}
        </div>
      </section>
      {/if}

      <section aria-labelledby="related-records" class="min-w-0 first:border-t-0 border-t border-border pt-4">
        <h2 class="mb-3 text-xl leading-snug font-semibold" id="related-records">Related records</h2>
        <div class="divide-y divide-border text-sm">
          <a
            class="block py-3 font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={`/admin/companies/${caseRow.companyId}`}
          >
            Open the company
          </a>
          <a
            class="block py-3 font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={`/admin/memberships?search=${encodeURIComponent(caseRow.companyName)}`}
          >
            Open memberships
          </a>
          <a
            class="block py-3 font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href="/admin/verification"
          >
            All verification cases
          </a>
        </div>
      </section>
    </div>
  </div>
<section aria-labelledby="audit-trail" class="min-w-0 first:border-t-0 border-t border-border pt-4">
        <h2 class="mb-3 text-xl leading-snug font-semibold" id="audit-trail">Audit trail</h2>
        <div class="min-w-0">
          {#if data.audit.length === 0}
            <p class="text-sm text-muted-foreground">No audit activity has been recorded yet.</p>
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
        </div>
      </section>
</div>
