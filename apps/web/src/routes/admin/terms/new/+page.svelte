<script lang="ts">
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import Field from "#lib/ui/field.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import type { PageProps } from "./$types"

  let { form }: PageProps = $props()
</script>

<div class="space-y-6">
  <PageHeader
    icon="calendar"
    accent="green"
    title="Create term"
    description="Add one academic term. The term starts as planned unless you choose another state."
  />

  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,720px)_280px]">
    <Panel padding="lg">
      <form method="post">
        <fieldset class="space-y-4">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
            Term details
          </legend>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field for="code" label="Code" helper="For example, 2026-2027-1.">
              <input
                id="code"
                name="code"
                class={inputClass}
                value={form?.values?.code ?? ""}
                maxlength="32"
                required
              />
            </Field>
            <Field for="state" label="State">
              <select
                id="state"
                name="state"
                class={selectClass}
                value={form?.values?.state ?? "planned"}
              >
                <option value="planned">Planned</option>
                <option value="active">Active</option>
                <option value="closed">Closed</option>
              </select>
            </Field>
          </div>

          <Field for="name" label="Name">
            <input
              id="name"
              name="name"
              class={inputClass}
              value={form?.values?.name ?? ""}
              maxlength="120"
              placeholder="AY 2026-2027 First Semester"
              required
            />
          </Field>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field for="startsAt" label="Start date">
              <input
                id="startsAt"
                name="startsAt"
                type="date"
                class={inputClass}
                value={form?.values?.startsAt ?? ""}
                required
              />
            </Field>
            <Field for="endsAt" label="End date">
              <input
                id="endsAt"
                name="endsAt"
                type="date"
                class={inputClass}
                value={form?.values?.endsAt ?? ""}
                required
              />
            </Field>
          </div>
        </fieldset>

        <div class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-lcc-line pt-6">
          <p class="text-sm text-lcc-stone">
            The code must be unique.
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <Button href="/admin/terms" variant="secondary">Cancel</Button>
            <Button type="submit">Create term</Button>
          </div>
        </div>
      </form>
    </Panel>

    <aside>
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>
        <ul class="mt-4 space-y-4 text-sm leading-6 text-lcc-stone">
          <li class="border-t border-lcc-line pt-4 first:border-0 first:pt-0">
            One term can be active at a time.
          </li>
          <li class="border-t border-lcc-line pt-4">
            The start date must come before the end date.
          </li>
          <li class="border-t border-lcc-line pt-4">
            Sections and placements use the term code.
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</div>
