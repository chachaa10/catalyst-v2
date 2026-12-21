<script lang="ts">
  import { deserialize } from "$app/forms"
  import { createForm } from "@tanstack/svelte-form"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { PageHeader, StatusBadge } from "#lib/components/app/index.js"
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
  import { formatCount, formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"

  import { caseTone } from "@/routes/admin/verification/status-tone.js"
  import { assignAuditorSchema, reopenCaseSchema } from "./schema.js"
  import type { PageProps } from "./$types"
  import { failureText } from "@/routes/admin/admin-action-transport.js"

  let { data, form }: PageProps = $props()

  type VerifiedCase = PageProps["data"]["caseRow"]

  let savedCase = $state<VerifiedCase | null>(null)
  let savedAudit = $state<PageProps["data"]["audit"] | null>(null)
  let notice = $state("")
  let failure = $state("")
  let announce = $state("")

  const caseRow = $derived(savedCase ?? data.caseRow)
  const audit = $derived(savedAudit ?? data.audit)
  const canAssignNow = $derived(caseRow.status === "submitted")
  const assignMode = $derived(caseRow.auditorId ? "reassign" : "assign")

  const auditorChoices = $derived(
    data.auditors.filter((auditor) => auditor.id !== caseRow.auditorId)
  )

  const isMessageCarrier = (value: unknown): value is { message: unknown } =>
    typeof value === "object" && value !== null && "message" in value;

  const isText = (value: unknown): value is string =>
    typeof value === "string";

  const messages = (errors: unknown[]) =>
    errors.flatMap((entry) => {
      if (isMessageCarrier(entry)) {
        const text = isText(entry.message)
          ? entry.message
          : (JSON.stringify(entry.message) ?? "");

        return text ? [text] : [];
      }

      const text = String(entry ?? "");

      return text ? [text] : [];
    })

  interface VerificationFailureData {
    readonly [key: string]: string | undefined;
    error?: string;
    message?: string;
  }

  const send = async (action: string, values: Record<string, string>) => {
    const response = await fetch(`?/${action}`, {
      body: new URLSearchParams(values),
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    })

    return deserialize<
      {
        audit?: PageProps["data"]["audit"];
        caseRow?: VerifiedCase;
        notice?: string;
      },
      VerificationFailureData
    >(await response.text())
  }

  const assignForm = createForm(() => ({
    defaultValues: data.values,
    onSubmit: async ({ value }) => {
      failure = ""

      if (assignMode === "reassign" && value.reason.trim().length === 0) {
        failure = "Enter a reason for the reassignment."

        return
      }

      const result = await send("assign", {
        auditorId: value.auditorId,
        mode: assignMode,
        reason: value.reason,
      })

      if (result.type === "success" && result.data) {
        if (result.data.caseRow) {
          savedCase = result.data.caseRow
        }

        if (result.data.audit) {
          savedAudit = result.data.audit
        }

        notice = result.data.notice ?? ""
        announce = "Case assigned."

        return
      }

      failure = result.type === "failure" && result.data
        ? withoutBracketHint(failureText(result.data, "The case was not assigned."))
        : "The case was not assigned."
    },
    validators: { onBlur: assignAuditorSchema, onSubmit: assignAuditorSchema },
  }))

  const assignValues = assignForm.useSelector((state) => state.values)

  const reopenForm = createForm(() => ({
    defaultValues: { reason: "" },
    onSubmit: async ({ value, formApi }) => {
      failure = ""
      const result = await send("reopen", { reason: value.reason })

      if (result.type === "success" && result.data) {
        if (result.data.caseRow) {
          savedCase = result.data.caseRow
        }

        if (result.data.audit) {
          savedAudit = result.data.audit
        }

        notice = result.data.notice ?? ""
        announce = "Case reopened."
        formApi.reset({ reason: "" })

        return
      }

      failure = result.type === "failure" && result.data
        ? withoutBracketHint(failureText(result.data, "The case was not reopened."))
        : "The case was not reopened."
    },
    validators: { onBlur: reopenCaseSchema, onSubmit: reopenCaseSchema },
  }))

  const isNoticeCarrier = (value: unknown): value is { notice: string } =>
    typeof value === "object" &&
    value !== null &&
    "notice" in value &&
    typeof value.notice === "string";

  const isErrorCarrier = (value: unknown): value is { error: string } =>
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string";

  const serverNotice = $derived(isNoticeCarrier(form) ? form.notice : "")

  const serverFailure = $derived(
    isErrorCarrier(form) ? withoutBracketHint(form.error) : ""
  )

  const shownNotice = $derived(notice || serverNotice)
  const shownFailure = $derived(failure || serverFailure)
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

  <p aria-live="polite" class="sr-only">{announce}</p>
  {#if shownNotice}
    <p class="text-sm font-medium text-success-ink" role="status">{shownNotice}</p>
  {/if}

  <dl class="grid grid-cols-2 gap-x-5 gap-y-4 rounded-xl border border-border bg-card px-4 py-4 sm:flex sm:flex-wrap sm:gap-x-8">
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
      <section aria-labelledby="case-record" class="grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 class="text-xl leading-snug font-semibold" id="case-record">Case record</h2>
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

      <section aria-labelledby="related-records" class="grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 class="text-xl leading-snug font-semibold" id="related-records">Related records</h2>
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

    <div class="min-w-0 space-y-6">
      {#if (data.canAssign && canAssignNow) || shownFailure}
      <section aria-labelledby="assign-auditor" class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 class="text-xl leading-snug font-semibold" id="assign-auditor">Auditor assignment</h2>
        {#if !data.canAssign}
          <p class="text-sm leading-6 text-muted-foreground">
            Your role cannot assign a case.
          </p>
          {#if shownFailure}<p class="text-sm font-medium text-danger-ink" role="alert">{shownFailure}</p>{/if}
        {:else if !canAssignNow}
          <p class="text-sm leading-6 text-muted-foreground">
            An auditor is assigned only while the case is submitted. This case
            is {formatStatus(caseRow.status).toLowerCase()}.
          </p>
          {#if shownFailure}<p class="text-sm font-medium text-danger-ink" role="alert">{shownFailure}</p>{/if}
        {:else}
          <p class="text-sm leading-6 text-muted-foreground">
            {caseRow.auditorName
              ? "One auditor holds the case. A reassign needs a reason and the old auditor loses access."
              : "One auditor decides the case."}
          </p>
          <form action="?/assign" method="post" class="grid gap-4" novalidate onsubmit={(event) => {
            event.preventDefault()
            void assignForm.handleSubmit()
          }}>
            <input name="mode" type="hidden" value={assignMode} />
            <assignForm.Field name="auditorId">
              {#snippet children(field)}
                {@const errors = messages(field.state.meta.errors)}
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label for="auditorId">Auditor account</Field.Label>
                  <NativeSelect
                    aria-describedby={errors.length ? "auditor-id-error" : undefined}
                    aria-invalid={errors.length ? true : undefined}
                    id="auditorId"
                    name={field.name}
                    onchange={(event) => field.handleChange(event.currentTarget.value)}
                    value={field.state.value}
                  >
                    <NativeSelectOption value="">Choose an auditor</NativeSelectOption>
                    {#each auditorChoices as auditor (auditor.id)}
                      <NativeSelectOption value={auditor.id}>{auditor.name}</NativeSelectOption>
                    {/each}
                  </NativeSelect>
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="auditor-id-error" />
                  {/if}
                </Field.Field>
              {/snippet}
            </assignForm.Field>

            {#if caseRow.auditorId}
              <assignForm.Field name="reason">
                {#snippet children(field)}
                  <Field.Field data-invalid={shownFailure ? true : undefined}>
                    <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <Field.Label for="assign-reason">Reason</Field.Label>
                      <span class="text-[13px] tabular-nums text-muted-foreground" id="assign-reason-count">
                        {field.state.value.length}/500
                      </span>
                    </div>
                    <Textarea
                      aria-describedby={shownFailure
                        ? "assign-reason-hint assign-reason-count assign-error"
                        : "assign-reason-hint assign-reason-count"}
                      aria-invalid={shownFailure ? true : undefined}
                      aria-required="true"
                      id="assign-reason"
                      maxlength={500}
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      placeholder="Say why the auditor changes."
                      value={field.state.value}
                    />
                    <Field.Description id="assign-reason-hint">
                      Required. The old auditor loses access and the new auditor is told.
                    </Field.Description>
                  </Field.Field>
                {/snippet}
              </assignForm.Field>
            {/if}

            {#if shownFailure}
              <p class="text-sm font-medium text-danger-ink" id="assign-error" role="alert">{shownFailure}</p>
            {/if}

            {#if auditorChoices.length === 0}
              <p class="text-[13px] leading-5 text-muted-foreground">
                No other active auditor is available. Add an auditor in the staff directory.
              </p>
            {:else}
              <Button class="min-h-11" disabled={assignValues.current.auditorId === ""} size="lg" type="submit">
                {caseRow.auditorId ? "Reassign auditor" : "Assign auditor"}
              </Button>
            {/if}
          </form>
        {/if}
      </section>
      {/if}

      {#if (data.canReopen && caseRow.status === "rejected") || shownFailure}
      <section aria-labelledby="reopen-case" class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 class="text-xl leading-snug font-semibold" id="reopen-case">Reopen case</h2>
        {#if data.canReopen && caseRow.status === "rejected"}
          <p class="text-sm leading-6 text-muted-foreground">
            Reopening returns the case to submitted and the auditor decides
            again. The reason is kept.
          </p>
          <form action="?/reopen" class="grid gap-4" method="post" novalidate onsubmit={(event) => {
            event.preventDefault()
            void reopenForm.handleSubmit()
          }}>
            <reopenForm.Field name="reason">
              {#snippet children(field)}
                {@const errors = messages(field.state.meta.errors)}
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <Field.Label for="reopen-reason">Reason</Field.Label>
                    <span class="text-[13px] tabular-nums text-muted-foreground" id="reopen-reason-count">
                      {field.state.value.length}/500
                    </span>
                  </div>
                  <Textarea
                    aria-describedby={errors.length ? "reopen-reason-hint reopen-reason-count reopen-error" : "reopen-reason-hint reopen-reason-count"}
                    aria-invalid={errors.length ? true : undefined}
                    aria-required="true"
                    id="reopen-reason"
                    maxlength={500}
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    placeholder="Say why the case returns to the auditor."
                    value={field.state.value}
                  />
                  <Field.Description id="reopen-reason-hint">
                    Required. The reason is kept on the case.
                  </Field.Description>
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="reopen-error" />
                  {/if}
                </Field.Field>
              {/snippet}
            </reopenForm.Field>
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
        {/if}
      </section>
      {/if}
    </div>
  </div>

  <section aria-labelledby="audit-trail" class="grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
    <h2 class="text-xl leading-snug font-semibold" id="audit-trail">Audit trail</h2>
    <div class="min-w-0">
      {#if audit.length === 0}
        <p class="text-sm text-muted-foreground">No audit activity has been recorded yet.</p>
      {:else}
        <ul class="divide-y divide-border text-sm">
          {#each audit as row (row.id)}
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
