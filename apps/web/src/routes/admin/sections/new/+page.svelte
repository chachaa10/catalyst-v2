<script lang="ts">
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const defaultTermCode = $derived(
    data.terms.find((term) => term.state === "active")?.code ?? ""
  )
</script>

<div class="space-y-8">
  <PageHeader
    icon="layers"
    accent="green"
    title="Create section"
    description="Open one section inside a program and a term."
  />

  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  <form method="post" class="grid max-w-[1040px] gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,280px)]">
    <Panel class="space-y-8">
      <fieldset>
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
          Section
        </legend>
        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <label class="block">
            <span class="text-sm font-semibold">Section code</span>
            <input
              class={`${inputClass} mt-2`}
              name="code"
              value={form?.values?.code ?? ""}
              placeholder="BSIT 4-A"
              maxlength="32"
              required
            />
            <span class="mt-2 block text-xs leading-5 text-lcc-stone">
              Use the same code as the student record.
            </span>
          </label>
          <label class="block">
            <span class="text-sm font-semibold">Term</span>
            <select
              class={selectClass}
              name="termCode"
              required
              value={form?.values?.termCode ?? defaultTermCode}
            >
              <option value="">Select a term</option>
              {#each data.terms as term (term.id)}
                <option value={term.code}>
                  {term.code} · {term.name}{term.state === "active" ? " (active)" : ""}
                </option>
              {/each}
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset class="border-t border-lcc-line pt-6">
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
          Program
        </legend>
        <div class="mt-4">
          <label class="block">
            <span class="text-sm font-semibold">Program</span>
            <select class={selectClass} name="programCode" required value={form?.values?.programCode ?? ""}>
              <option value="">Select a program</option>
              {#each data.programs as program (program.code)}
                <option value={program.code}>{program.code.toUpperCase()} · {program.name}</option>
              {/each}
            </select>
            <span class="mt-2 block text-xs leading-5 text-lcc-stone">
              The section belongs to one program.
            </span>
          </label>
        </div>
      </fieldset>

      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-lcc-line pt-6">
        <p class="text-sm text-lcc-stone">Add courses after the section exists.</p>
        <div class="flex gap-3">
          <Button href="/admin/sections" variant="secondary">Cancel</Button>
          <Button type="submit">Create section</Button>
        </div>
      </div>
    </Panel>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>
        <ul class="mt-4 space-y-4 text-sm leading-6 text-lcc-stone">
          <li>Confirm the active term. One term is active at a time.</li>
          <li>Use the program code from the catalog.</li>
          <li>The section appears in placement and report filters after creation.</li>
        </ul>
      </Panel>
    </aside>
  </form>
</div>
