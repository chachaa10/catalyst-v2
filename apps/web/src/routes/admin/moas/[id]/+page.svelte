<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "$lib/components/ui/form/index.js"

  import Button from "#lib/ui/button.svelte"
  import { selectClass, textareaClass } from "#lib/ui/controls.ts"
  import { decideMoaSchema } from "./schema.js"
  import type { PageProps } from "./$types"

  import { formatDate, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  import SummaryBand from "#lib/ui/summary-band.svelte"

  let { data, form }: PageProps = $props()
  const moa = $derived(data.moa)
  const superform = superForm(data.decideForm, { validators: zod4Client(decideMoaSchema) })

  const { form: formData, enhance, message } = superform
</script>

<div class="space-y-8">
  <PageHeader
    icon="file-text"
    accent="blue"
    title={moa.companyName}
    description="Memorandum of agreement"
  >
    <Button href="/admin/moas" variant="secondary">Back to MOAs</Button>
  </PageHeader>

  <SummaryBand
    items={[
      { label: "Status", tone: statusTone(moa.status), value: formatStatus(moa.status) },

      { label: "Start", value: formatDate(moa.startsAt) },

      { label: "End", value: formatDate(moa.endsAt) },
    ]}
  />

  {#if form?.success}
    <Notice tone="success">The MOA decision is now final.</Notice>
  {/if}

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Agreement</h2>

        <dl class="mt-4 divide-y divide-border">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Company</dt>

            <dd class="text-right font-medium">{moa.companyName}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Start</dt>

            <dd class="text-right font-medium">{formatDate(moa.startsAt)}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">End</dt>

            <dd class="text-right font-medium">{formatDate(moa.endsAt)}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Uploaded by</dt>

            <dd class="text-right font-mono text-xs">{moa.uploadedBy}</dd>
          </div>
        </dl>
      </Panel>

      {#if moa.rejectionReason}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Rejection reason</h2>

          <p class="mt-3 text-sm leading-6">{moa.rejectionReason}</p>
        </Panel>
      {/if}
    </div>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Decision</h2>

        {#if moa.status === "pending"}
          <form method="post" action="?/decide" use:enhance class="mt-4 space-y-4">
            <Form.Field form={superform} name="decision">
              {#snippet children({ constraints })}
                <Form.Label>Decision</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <select
                      {...props}
                      bind:value={$formData.decision}
                      class={selectClass}
                    >
                      <option value="approve">Approve MOA</option>

                      <option value="reject">Reject MOA</option>
                    </select>
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="reason">
              {#snippet children({ constraints })}
                <Form.Label>Reason</Form.Label>

                <p class="text-xs leading-5 text-muted-foreground">
                  Rejection needs a reason.
                </p>

                <Form.Control>
                  {#snippet children({ props })}
                    <textarea
                      {...props}
                      {...constraints}
                      bind:value={$formData.reason}
                      class={textareaClass}
                      maxlength={500}
                      rows={3}
                    ></textarea>
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Button type="submit" size="sm">
              {$formData.decision === "reject" ? "Reject MOA" : "Approve MOA"}
            </Button>
          </form>
        {:else}
          <p class="mt-3 text-sm leading-6 text-muted-foreground">
            This MOA status allows no decision.
          </p>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>

        <a
          class="mt-4 block text-sm font-semibold text-primary underline-offset-4 hover:underline"
          href={`/admin/companies/${moa.companyId}`}
        >
          Open company
        </a>
      </Panel>
    </aside>
  </div>
</div>
