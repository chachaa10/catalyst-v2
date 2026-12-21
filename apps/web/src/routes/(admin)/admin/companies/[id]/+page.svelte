<script lang="ts">
  import { deserialize } from "$app/forms"
  import { createForm } from "@tanstack/svelte-form"
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
  import { untrack } from "svelte"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { PageHeader, StatusBadge } from "#lib/components/app/index.js"
  import { formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"

  import { companyTone } from "@/routes/admin/companies/status-tone.js"
  import { companyDecisionFormSchema } from "./schema.js"
  import type { PageProps } from "./$types"
  import { failureText } from "@/routes/admin/admin-action-transport.js"
  import type { AdminFailureData } from "@/routes/admin/admin-action-transport.js"
  import { z } from "zod"


  let { data, form }: PageProps = $props()

  const formFeedbackSchema = z.object({
    error: z.string().optional(),
    notice: z.string().optional(),
  })

  type Company = PageProps["data"]["company"]

  let savedCompany = $state<Company | null>(null)
  let savedAudit = $state<PageProps["data"]["audit"] | null>(null)
  let notice = $state("")
  let failure = $state("")
  let announce = $state("")

  const company = $derived(savedCompany ?? data.company)
  const audit = $derived(savedAudit ?? data.audit)
  const options = $derived(data.decisionOptions)

  const decisionSchema = z.enum(["approve", "reject", "suspend", "reinstate"])

  const defaults = {
    decision: decisionSchema.parse(untrack(() => data.values.decision)),
    reason: untrack(() => data.values.reason),
  } satisfies z.input<typeof companyDecisionFormSchema>

  const decideForm = createForm(() => ({
    defaultValues: defaults,
    onSubmit: async ({ value }) => {
      failure = ""

      const response = await fetch(`?/decide`, {
        body: new URLSearchParams({
          decision: value.decision,
          reason: value.reason,
        }),
        headers: { accept: "application/json", "x-sveltekit-action": "true" },
        method: "POST",
      })

      const result = deserialize<
        {
          announce?: string;
          audit?: PageProps["data"]["audit"];
          company?: Company;
          notice?: string;
        },
        AdminFailureData
      >(await response.text())

      if (result.type === "success" && result.data) {
        if (result.data.company) {
          savedCompany = result.data.company
        }

        if (result.data.audit) {
          savedAudit = result.data.audit
        }

        notice = result.data.notice ?? ""
        announce = result.data.announce ?? ""

        return
      }

      failure = result.type === "failure" && result.data
        ? withoutBracketHint(failureText(result.data, "The company was not changed."))
        : "The company was not changed."
    },
    validators: { onBlur: companyDecisionFormSchema, onSubmit: companyDecisionFormSchema },
  }))

  const formFeedback = $derived(formFeedbackSchema.safeParse(form).data)

  const serverNotice = $derived(formFeedback?.notice ?? "")

  const serverFailure = $derived(
    withoutBracketHint(formFeedback?.error ?? "")
  )

  const shownNotice = $derived(notice || serverNotice)
  const shownFailure = $derived(failure || serverFailure)
</script>

<svelte:head>
  <title>{company.name} | Companies | Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader title={company.name} description={company.industry}>
    {#snippet breadcrumb()}
      <Button class="min-h-11 w-fit -ml-3" href="/admin/companies" variant="ghost">
        <ArrowLeftIcon class="size-4" aria-hidden="true" />
        Back to companies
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
      <dd class="flex items-center"><StatusBadge label={formatStatus(company.status)} tone={companyTone(company.status)} /></dd>
    </div>
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Members</dt>
      <dd class="font-semibold tabular-nums wrap-anywhere">{company.members}</dd>
    </div>
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Active placements</dt>
      <dd class="font-semibold tabular-nums wrap-anywhere">{company.activePlacements}</dd>
    </div>
    <div class="grid min-w-0 gap-1">
      <dt class="text-sm text-muted-foreground">Postings</dt>
      <dd class="font-semibold tabular-nums wrap-anywhere">{company.postings}</dd>
    </div>
  </dl>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.62fr)]">
    <div class="min-w-0 space-y-6">
      <section aria-labelledby="company-record" class="grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 class="text-xl leading-snug font-semibold" id="company-record">Company record</h2>
        <div class="space-y-3">
          {#if company.description}
            <p class="max-w-[70ch] text-sm leading-6 text-muted-foreground">
              {company.description}
            </p>
          {/if}

          <dl class="divide-y divide-border text-sm">
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">MOA</dt>
              <dd class="wrap-anywhere font-medium">
                {company.moaEndsAt
                  ? `Ends ${formatDate(company.moaEndsAt)}`
                  : "No MOA"}
              </dd>
            </div>
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">Contact</dt>
              <dd class="wrap-anywhere font-medium">{company.contactName}</dd>
            </div>
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">Email</dt>
              <dd class="min-w-0 wrap-anywhere">
                <a
                  class="font-medium text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  href={`mailto:${company.contactEmail}`}
                >
                  {company.contactEmail}
                </a>
              </dd>
            </div>
            <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
              <dt class="text-muted-foreground">Address</dt>
              <dd class="max-w-[40ch] wrap-anywhere font-medium">{company.address}</dd>
            </div>
            {#if company.website}
              <div class="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3 py-3">
                <dt class="text-muted-foreground">Website</dt>
                <dd class="min-w-0 wrap-anywhere">
                  <a
                    class="font-medium break-all text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
        </div>
      </section>

      {#if company.rejectionReason || company.suspensionReason}
        <section aria-labelledby="decision-notes" class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
          <h2 class="text-xl leading-snug font-semibold" id="decision-notes">Decision notes</h2>
          <div class="space-y-4">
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
          </div>
        </section>
      {/if}
    </div>

    <div class="min-w-0 space-y-6">
      <section aria-labelledby="account-actions" class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 class="text-xl leading-snug font-semibold" id="account-actions">Account actions</h2>
        <div class="space-y-4">
          {#if options.length === 0}
            <p class="text-sm leading-6 text-muted-foreground">
              {company.status === "rejected"
                ? "The employer resubmits the company. The account returns to pending."
                : company.status === "pending"
                  ? "A Company Auditor reviews this registration. No admin action is available."
                  : "No account action is available to you for this status."}
            </p>
          {:else}
            {#each options as option (option.decision)}
              {@const isSuspend = option.decision === "suspend"}
              <form
                action="?/decide"
                class="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
                method="post"
                novalidate
                onsubmit={(event) => {
                  event.preventDefault()
                  decideForm.setFieldValue("decision", option.decision)
                  void decideForm.handleSubmit()
                }}
              >
                <input name="decision" type="hidden" value={option.decision} />

                <div class="grid gap-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="text-base font-semibold text-foreground">
                      {isSuspend ? "Suspend company" : "Reinstate company"}
                    </h3>
                    <StatusBadge
                      label={formatStatus(company.status)}
                      tone={companyTone(company.status)}
                    />
                  </div>
                  <p class="text-sm leading-6 text-muted-foreground">
                    {isSuspend
                      ? "The company loses access and the employer is told."
                      : "The company works again and the employer is told."}
                  </p>
                </div>

                <decideForm.Field name="reason">
                  {#snippet children(field)}
                    {@const errors = [
                      ...new Set(
                        field.state.meta.errors
                          .map((entry) =>
                            typeof entry === "object" &&
                            entry !== null &&
                            "message" in entry
                              ? String(
                                  (entry as { message: unknown }).message ?? ""
                                )
                              : String(entry ?? "")
                          )
                          .filter(Boolean)
                      ),
                    ]}
                    <Field.Field data-invalid={errors.length || shownFailure ? true : undefined}>
                      <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <Field.Label for="decision-reason">Reason</Field.Label>
                        <span class="text-[13px] tabular-nums text-muted-foreground" id="decision-reason-count">
                          {field.state.value.length}/500
                        </span>
                      </div>
                      <Textarea
                        aria-describedby={errors.length || shownFailure
                          ? "decision-reason-hint decision-reason-count decision-error"
                          : "decision-reason-hint decision-reason-count"}
                        aria-invalid={errors.length || shownFailure ? true : undefined}
                        aria-required="true"
                        id="decision-reason"
                        maxlength={500}
                        name={field.name}
                        onblur={field.handleBlur}
                        oninput={(event) => field.handleChange(event.currentTarget.value)}
                        placeholder="Say why the account changes."
                        value={field.state.value}
                      />
                      <Field.Description id="decision-reason-hint">
                        Required. The reason is recorded and the employer reads it.
                      </Field.Description>
                      {#if errors.length}
                        <Field.Error errors={errors.map((message) => ({ message }))} id="decision-error" />
                      {/if}
                    </Field.Field>
                  {/snippet}
                </decideForm.Field>

                <Button
                  class="min-h-11 w-full sm:w-fit"
                  size="lg"
                  type="submit"
                  variant={isSuspend ? "destructive" : "default"}
                >
                  {isSuspend ? "Suspend company" : "Reinstate company"}
                </Button>

                {#if shownFailure}
                  <p class="text-sm font-medium text-danger-ink" role="alert">{shownFailure}</p>
                {/if}
                {#if shownNotice}
                  <p class="text-sm font-medium text-success-ink" role="status">{shownNotice}</p>
                {/if}
              </form>
            {/each}
          {/if}
        </div>
      </section>

      <section aria-labelledby="related-records" class="grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 class="text-xl leading-snug font-semibold" id="related-records">Related records</h2>
        <div class="divide-y divide-border text-sm">
          <a
            class="block py-3 font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={`/admin/memberships?search=${encodeURIComponent(company.name)}`}
          >
            Open memberships
          </a>
          <a
            class="block py-3 font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={`/admin/verification?search=${encodeURIComponent(company.name)}`}
          >
            Open verification cases
          </a>
          <a
            class="block py-3 font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={`/admin/placements?search=${encodeURIComponent(company.name)}`}
          >
            Open placements
          </a>
        </div>
      </section>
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
