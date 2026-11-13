<script lang="ts">
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import Button from "#lib/ui/button.svelte"
  import { Switch } from "#lib/components/ui/switch/index.js"
  import { inputClass } from "#lib/ui/controls.ts"

  import type { PageProps } from "./$types"
  import { enhance } from "$app/forms"

  let { data, form }: PageProps = $props()

  let query = $state("")
  const normalizedQuery = $derived(query.trim().toLowerCase())
  const matches = (code: string, name: string) =>
    normalizedQuery === "" ||
    code.toLowerCase().includes(normalizedQuery) ||
    name.toLowerCase().includes(normalizedQuery)
</script>

<div class="space-y-6">
  <PageHeader
    icon="graduation-cap"
    accent="green"
    title="Programs"
    description="Manage programs and the year OJT starts."
  />

  {#if form?.saved}
    <Notice tone="success">The OJT start years take effect immediately.</Notice>
  {/if}
  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  <Panel padding="none">
    <form novalidate method="post" use:enhance>
      <div class="border-b border-lcc-line p-4">
        <label class="block max-w-md">
          <span class="text-sm font-semibold">Search</span>
          <input
            class={`${inputClass} mt-2`}
            placeholder="Program code or name"
            bind:value={query}
            onkeydown={(event) => {
              if (event.key === "Enter") event.preventDefault()
            }}
          />
        </label>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[640px] border-collapse text-left tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th class="px-5 py-3">Program</th>
              <th class="px-5 py-3">Students</th>
              <th class="px-5 py-3">Sections</th>
              <th class="px-5 py-3">OJT starts</th>
            </tr>
          </thead>
          <tbody>
            {#each data.programs as program (program.id)}
              <tr
                class={[
                  "border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50",
                  { hidden: !matches(program.code, program.name) },
                ]}
              >
                <td class="px-5 py-3">
                  <input type="hidden" name="id" value={program.id} />
                  <p class="text-sm font-semibold">
                    {program.code.toUpperCase()} · {program.name}
                  </p>
                </td>
                <td class="px-5 py-3 text-sm text-lcc-stone">{program.studentCount}</td>
                <td class="px-5 py-3 text-sm text-lcc-stone">{program.sectionCount}</td>
                <td class="px-5 py-3">
                  <div class="group/ojt flex items-center gap-2">
                    <span class="text-xs text-lcc-stone group-has-[[data-state=unchecked]]/ojt:text-secondary-foreground">
                      3rd Year
                    </span>
                    <Switch
                      name="ojtStartYear_{program.id}"
                      value="4"
                      checked={program.ojtStartYear === 4}
                      class="data-unchecked:bg-lcc-terracotta"
                      aria-label="OJT starts in 4th year"
                    />
                    <span class="text-xs text-lcc-stone group-has-[[data-state=checked]]/ojt:text-foreground">
                      4th Year
                    </span>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-lcc-line px-5 py-4">
        <p class="text-xs leading-5 text-lcc-stone">
          Civil Engineering starts in 3rd year. All other programs start in 4th
          year. Change the value any time.
        </p>
        <Button type="submit">Save changes</Button>
      </div>
    </form>
  </Panel>
</div>
