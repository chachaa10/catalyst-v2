<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"

  import Button from "#lib/ui/button.svelte"
  import { textareaClass } from "#lib/ui/controls.ts"
  import { reopenCaseSchema } from "./schema.js"
  import type { PageProps } from "./$types"

  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"

  import SummaryBand from "#lib/ui/summary-band.svelte"
  import { formatDate, formatDateTime, formatStatus, statusTone } from "#lib/admin/format.ts"

  let { data, form }: PageProps = $props()
  const verificationCase = $derived(data.caseRow)
  const canReopen = $derived(verificationCase.status === "rejected")

  const superform = superForm(data.reopenForm, { validators: zod4Client(reopenCaseSchema) })
  const { form: formData, enhance, message } = superform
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

    <span class="text-sm text-muted-foreground">Case {verificationCase.id}</span>
  </div>

  {#if form?.success}
    <Notice tone="success">The case is open again. The auditor decides again.</Notice>
  {/if}

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Reopened", value: formatDate(verificationCase.reopenedAt) },

      { label: "Program", value: verificationCase.programCode.toUpperCase() },

      { label: "Term", value: verificationCase.termCode },

      { label: "Decision date", value: formatDate(verificationCase.decisionDate) },
    ]}
  />

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
    <div class="space-y-6">
      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Case details</h2>

        <dl class="mt-5 divide-y divide-border text-sm">
          <div class="flex items-center justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Company</dt>

            <dd>
              <a
                class="font-semibold text-primary underline underline-offset-4"
                href="/admin/companies/{verificationCase.companyId}"
              >
                {verificationCase.companyName}
              </a>
            </dd>
          </div>

          <div class="flex items-center justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Auditor account</dt>

            <dd class="font-mono text-xs text-muted-foreground">{verificationCase.auditorId ?? "Not assigned"}</dd>
          </div>

          <div class="flex items-center justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Decision date</dt>

            <dd>{formatDateTime(verificationCase.decisionDate)}</dd>
          </div>

          {#if verificationCase.reopenedAt}
            <div class="flex items-center justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Reopened</dt>

              <dd>{formatDateTime(verificationCase.reopenedAt)}</dd>
            </div>

            <div class="flex items-center justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Reopened by</dt>

              <dd class="font-mono text-xs text-muted-foreground">{verificationCase.reopenedById ?? "Unknown"}</dd>
            </div>
          {/if}
        </dl>
      </Panel>

      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Decision record</h2>

        {#if verificationCase.decisionReason}
          <p class="mt-4 max-w-[70ch] text-sm leading-6 text-muted-foreground">
            {verificationCase.decisionReason}
          </p>
        {:else}
          <p class="mt-4 max-w-[70ch] text-sm leading-6 text-muted-foreground">
            The auditor left no decision reason.
          </p>
        {/if}
      </Panel>
    </div>

    <div class="space-y-6">
      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Reopen case</h2>

        {#if canReopen}
          <p class="mt-2 max-w-[46ch] text-sm leading-6 text-muted-foreground">
            Reopening clears the decision and returns the case to the auditor.
          </p>

          <form method="post" action="?/reopen" use:enhance class="mt-5 space-y-4">
            <Form.Field form={superform} name="reason">
              {#snippet children({ constraints })}
                <Form.Label>Reason</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <textarea
                      {...props}
                      {...constraints}
                      bind:value={$formData.reason}
                      class={textareaClass}
                      maxlength={500}
                      placeholder="Explain why the case is reopened"
                    ></textarea>
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Button type="submit" variant="danger">Reopen case</Button>
          </form>
        {:else}
          <p class="mt-2 max-w-[46ch] text-sm leading-6 text-muted-foreground">
            You can reopen only a rejected case.
          </p>

          <p class="mt-2 max-w-[46ch] text-sm leading-6 text-muted-foreground">
            The case is {formatStatus(verificationCase.status).toLowerCase()}.
          </p>
        {/if}
      </Panel>

      <Panel padding="lg">
        <h2 class="text-xl font-semibold">Related records</h2>

        <div class="mt-4 space-y-3 text-sm">
          <a
            class="flex items-center justify-between gap-3 text-primary underline underline-offset-4"
            href="/admin/companies/{verificationCase.companyId}"
          >
            Open the company
          </a>

          <a
            class="flex items-center justify-between gap-3 text-primary underline underline-offset-4"
            href="/admin/verification"
          >
            All verification cases
          </a>
        </div>
      </Panel>
    </div>
  </div>
</div>
