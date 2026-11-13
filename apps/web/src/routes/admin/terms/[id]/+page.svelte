<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"
  import Field from "#lib/ui/field.svelte"

  import {
    formatCount,
    formatDate,
    formatDateTime,
    formatStatus,
    statusTone,
  } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { updateTermSchema } from "@catalyst-v2/core/academics/contract"

  import { inputClass, selectClass, textareaClass } from "#lib/ui/controls.ts"
  import { Input } from "#lib/components/ui/input/index.js"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()
  const superform = superForm(data.updateForm, { validators: zod4Client(updateTermSchema) })

  const { form: updateData, enhance: updateEnhance } = superform
  const updateMessage = superform.message
  const audit = $derived(data.audit)
  const term = $derived(data.term)
</script>

<div class="space-y-6">

  <PageHeader
    icon="calendar"
    accent="green"
    title={term.name}

    description={`${term.code} / ${formatDate(term.startsAt)} to ${formatDate(term.endsAt)}`}
  >
    <StatusDot label={formatStatus(term.state)} tone={statusTone(term.state)} />

    <Button href="/admin/terms" variant="secondary">Back to terms</Button>
  </PageHeader>

  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  {#if $updateMessage}
    <Notice tone="error">{$updateMessage}</Notice>
  {/if}

  {#if term.archivedAt}
    <Notice tone="warning">
      This term sits in the archive. Restore it before you change its details or state.
    </Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Audit events", value: formatCount(audit.length, "event") },

      { label: "Sections", value: formatCount(term.sectionCount, "section") },

      { label: "Students", value: formatCount(term.studentCount, "student") },

      { label: "Courses", value: formatCount(term.courseCount, "course") },
    ]}
  />

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      {#if !term.archivedAt}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Edit term</h2>

          <p class="mt-1 text-sm leading-6 text-lcc-stone">
            Update the code, name, or dates. The audit log records the change.
          </p>

          <form method="post" action="?/update" use:updateEnhance class="mt-4 grid gap-4 sm:grid-cols-2">
            <Form.Field form={superform} name="code">
              {#snippet children({ constraints })}
                <Form.Label>Term code</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <Input
                      {...props}

                      {...constraints}

                      bind:value={$updateData.code}

                      autocomplete="off"

                      maxlength={32}
                    />
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="name">
              {#snippet children({ constraints })}
                <Form.Label>Term name</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <Input
                      {...props}

                      {...constraints}

                      bind:value={$updateData.name}

                      autocomplete="off"

                      maxlength={120}
                    />
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="startsAt">
              {#snippet children({ constraints })}
                <Form.Label>Start date</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <Input
                      {...props}

                      {...constraints}

                      type="date"

                      bind:value={$updateData.startsAt}
                    />
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="endsAt">
              {#snippet children({ constraints })}
                <Form.Label>End date</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <Input
                      {...props}

                      {...constraints}

                      type="date"

                      bind:value={$updateData.endsAt}
                    />
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <div class="sm:col-span-2">
              <Button type="submit" variant="secondary">Save changes</Button>
            </div>
          </form>
        </Panel>
      {/if}

      {#if !term.archivedAt}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Term state</h2>

          <p class="mt-1 text-sm leading-6 text-lcc-stone">
            Only one term can be active. A closed term can be active again.
          </p>

          {#if data.transitions.length === 0}
            <Notice tone="info" class="mt-4">
              This term has no available transitions.
            </Notice>
          {:else}
            <form method="post" action="?/state" class="mt-4 space-y-4">
              <Field
                for="state"
                label="Next state"
                helper="The change is stored in the audit log."
              >
                <select id="state" name="state" class={selectClass} required>
                  {#each data.transitions as next (next)}
                    <option value={next}>{formatStatus(next)}</option>
                  {/each}
                </select>
              </Field>

              <Field for="note" label="Note" optional>
                <textarea
                  id="note"
                  name="note"
                  class={textareaClass}
                  maxlength="500"
                  placeholder="Add context for the state change."
                ></textarea>
              </Field>

              <Button type="submit">Update state</Button>
            </form>
          {/if}
        </Panel>
      {/if}

      <Panel padding="none">
        <div class="border-b border-lcc-line px-5 py-4 sm:px-6">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Audit</h2>

          <p class="mt-1 text-sm text-lcc-stone">
            Term state changes are recorded here.
          </p>
        </div>

        {#if audit.length === 0}
          <EmptyState
            title="No audit entries."
            description="State changes will appear after the first update."
          />
        {:else}
          <ul class="divide-y divide-lcc-line">
            {#each audit as row (row.id)}
              <li class="px-5 py-4 sm:px-6">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <StatusDot
                      label={formatStatus(row.outcome)}
                      tone={statusTone(row.outcome)}
                    />

                    <span class="text-sm font-medium">{formatStatus(row.action)}</span>
                  </div>

                  <time class="text-[13px] text-lcc-stone" datetime={new Date(row.createdAt).toISOString()}>
                    {formatDateTime(row.createdAt)}
                  </time>
                </div>

                {#if row.reason}
                  <p class="mt-2 text-sm leading-6 text-lcc-stone">{row.reason}</p>
                {/if}

                <p class="mt-2 text-[13px] text-lcc-stone">
                  {row.actorRole ?? "System"}

                  {row.actorId ? `/ ${row.actorId}` : ""}
                </p>
              </li>
            {/each}
          </ul>
        {/if}
      </Panel>
    </div>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Record</h2>

        <dl class="mt-4 divide-y divide-lcc-line border-t border-lcc-line">
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Code</dt>

            <dd class="text-right text-sm font-medium tabular-nums">{term.code}</dd>
          </div>

          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Starts</dt>

            <dd class="text-right text-sm font-medium">{formatDate(term.startsAt)}</dd>
          </div>

          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Ends</dt>

            <dd class="text-right text-sm font-medium">{formatDate(term.endsAt)}</dd>
          </div>

          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Created</dt>

            <dd class="text-right text-sm font-medium">{formatDateTime(term.createdAt)}</dd>
          </div>

          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Updated</dt>

            <dd class="text-right text-sm font-medium">{formatDateTime(term.updatedAt)}</dd>
          </div>
        </dl>
      </Panel>

      <Panel>
        {#if term.archivedAt}
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Restore term</h2>

          <p class="mt-1 text-sm leading-6 text-lcc-stone">
            Restored terms keep their previous state. Review the state when the records are ready.
          </p>

          <form method="post" action="?/restore" class="mt-4 space-y-4">
            <Field for="restore-reason" label="Reason" optional>
              <input
                id="restore-reason"
                name="reason"
                class={inputClass}
                maxlength="500"
                placeholder="Why is this term restored?"
              />
            </Field>

            <Button type="submit" variant="secondary">Restore term</Button>
          </form>
        {:else}
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Archive term</h2>

          <p class="mt-1 text-sm leading-6 text-lcc-stone">
            Archiving hides the term from active lists. The term must not be active and must have no active sections.
          </p>

          <form method="post" action="?/archive" class="mt-4 space-y-4">
            <Field for="archive-reason" label="Reason">
              <textarea
                id="archive-reason"
                name="reason"
                class={textareaClass}
                maxlength="500"
                required
                placeholder="Why is this term archived?"
              ></textarea>
            </Field>

            <Button type="submit" variant="danger">Archive term</Button>
          </form>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Related records</h2>

        <ul class="mt-3 divide-y divide-lcc-line">
          <li>
            <a
              href={`/admin/sections?term=${encodeURIComponent(term.code)}`}
              class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-lcc-ink hover:text-lcc-cobalt-deep"
            >
              Sections
              <span class="text-lcc-stone">Open list</span>
            </a>
          </li>

          <li>
            <a
              href="/admin/catalog"
              class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-lcc-ink hover:text-lcc-cobalt-deep"
            >
              Course catalog
              <span class="text-lcc-stone">Open</span>
            </a>
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</div>
