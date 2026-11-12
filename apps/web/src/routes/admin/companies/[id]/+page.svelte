<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"

  import { formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/components/ui/button.svelte"
  import { selectClass, textareaClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"

  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import { decideCompanySchema } from "./schema.js"

  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()
  const company = $derived(data.company)
  const superform = superForm(data.decideForm, { validators: zod4Client(decideCompanySchema) })

  const { form: formData, enhance, message, constraints } = superform
</script>

<div class="space-y-8">
  <PageHeader
    icon="building"
    accent="blue"
    title={company.name}
    description={company.industry}
  >
    <Button href="/admin/companies" variant="secondary">
      Back to companies
    </Button>
  </PageHeader>

  <SummaryBand
    items={[
      {
        label: "Status",
        tone: statusTone(company.status),
        value: formatStatus(company.status),
      },

      { label: "Members", value: String(company.members) },

      { label: "Active placements", value: String(company.activePlacements) },

      { label: "Postings", value: String(company.postings) },
    ]}
  />

  {#if form?.success}
    <Notice tone="success">Saved. The company shows the new decision.</Notice>
  {/if}
  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">
          Company record
        </h2>

        {#if company.description}
          <p class="mt-3 max-w-[70ch] text-sm leading-6 text-muted-foreground">
            {company.description}
          </p>
        {/if}

        <dl class="mt-4 divide-y divide-border">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Accreditation</dt>
            <dd class="text-right font-medium">
              {company.accreditation ?? "Not set"}
            </dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">MOA</dt>
            <dd class="text-right font-medium">
              {company.moaStatus ? formatStatus(company.moaStatus) : "No MOA"}
            </dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Contact</dt>
            <dd class="text-right font-medium">{company.contactName}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Email</dt>
            <dd class="text-right">
              <a
                class="font-medium text-cobalt-deep underline-offset-4 hover:underline"
                href={`mailto:${company.contactEmail}`}
              >
                {company.contactEmail}
              </a>
            </dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Address</dt>
            <dd class="max-w-[40ch] text-right font-medium">
              {company.address}
            </dd>
          </div>

          {#if company.website}
            <div class="flex justify-between gap-4 py-3 text-sm">
              <dt class="text-muted-foreground">Website</dt>
              <dd class="text-right">
                <a
                  class="font-medium break-all text-cobalt-deep underline-offset-4 hover:underline"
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
      </Panel>

      {#if company.rejectionReason || company.suspensionReason}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">
            Decision notes
          </h2>

          <dl class="mt-4 space-y-4">
            {#if company.rejectionReason}
              <div>
                <dt
                  class="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground"
                >
                  Rejection reason
                </dt>
                <dd class="mt-1 text-sm leading-6">
                  {company.rejectionReason}
                </dd>
              </div>
            {/if}

            {#if company.suspensionReason}
              <div>
                <dt
                  class="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground"
                >
                  Suspension reason
                </dt>
                <dd class="mt-1 text-sm leading-6">
                  {company.suspensionReason}
                </dd>
              </div>
            {/if}
          </dl>
        </Panel>
      {/if}
    </div>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Decision</h2>

        {#if data.decisionOptions.length === 0}
          <p class="mt-3 text-sm leading-6 text-muted-foreground">
            This company status allows no decision.
          </p>
        {:else}
          <form
            method="post"
            action="?/decide"
            use:enhance
            class="mt-4 space-y-4"
          >
            {#if $message}
              <Notice tone="error">{$message}</Notice>
            {/if}

            <Form.Field form={superform} name="decision">
              <Form.Control>
                {#snippet children({ props })}
                  <Form.Label>Action</Form.Label>
                  <select
                    {...props}
                    {...$constraints.decision}
                    bind:value={$formData.decision}
                    class={selectClass}
                  >
                    {#each data.decisionOptions as option (option.value)}
                      <option value={option.value}>{option.label}</option>
                    {/each}
                  </select>
                {/snippet}
              </Form.Control>
              <Form.FieldErrors />
            </Form.Field>

            <Form.Field form={superform} name="reason">
              <Form.Control>
                {#snippet children({ props })}
                  <Form.Label>Reason</Form.Label>
                  <textarea
                    {...props}
                    {...$constraints.reason}
                    bind:value={$formData.reason}
                    class={textareaClass}
                    rows="3"
                  ></textarea>
                  <p class="mt-2 text-xs leading-5 text-muted-foreground">
                    Rejecting, suspending, or reinstating needs a reason.
                  </p>
                {/snippet}
              </Form.Control>
              <Form.FieldErrors />
            </Form.Field>

            <Form.Button>
              <Button size="sm" type="submit">Apply decision</Button>
            </Form.Button>
          </form>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>
        <div class="mt-4 space-y-3">
          <a
            class="block text-sm font-semibold text-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/memberships?search=${encodeURIComponent(company.name)}`}
          >
            Open memberships
          </a>

          <a
            class="block text-sm font-semibold text-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/moas?search=${encodeURIComponent(company.name)}`}
          >
            Open MOAs
          </a>

          <a
            class="block text-sm font-semibold text-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/placements?search=${encodeURIComponent(company.name)}`}
          >
            Open placements
          </a>
        </div>
      </Panel>
    </aside>
  </div>
</div>
