<script lang="ts">
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import Button from "#lib/ui/button.svelte"
  import { Switch } from "#lib/components/ui/switch/index.js"

  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()
</script>

<div class="space-y-6">
  <PageHeader
    icon="graduation-cap"
    accent="green"
    title="Programs"
    description="Manage programs and the year OJT starts."
  />

  {#if form?.saved}
    <Notice tone="success">The OJT start year is saved.</Notice>
  {/if}
  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  <Panel padding="none">
    <div class="overflow-x-auto">
      <table class="w-full min-w-[640px] text-left">
        <thead>
          <tr class="border-b border-lcc-line bg-lcc-chalk/70">
            <th class="px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">Program</th>
            <th class="px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">Students</th>
            <th class="px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">Sections</th>
            <th class="px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">OJT starts</th>
          </tr>
        </thead>
        <tbody>
          {#each data.programs as program (program.id)}
            <tr class="border-b border-lcc-line/70 last:border-0">
              <td class="px-5 py-3">
                <p class="text-sm font-semibold">{program.code.toUpperCase()} · {program.name}</p>
              </td>
              <td class="px-5 py-3 text-sm text-lcc-stone">{program.studentCount}</td>
              <td class="px-5 py-3 text-sm text-lcc-stone">{program.sectionCount}</td>
              <td class="px-5 py-3">
                <form method="post" class="flex items-center gap-2">
                  <input type="hidden" name="id" value={program.id} />
                  <div class="group/ojt flex items-center gap-2">
                    <span
                      class="text-xs text-lcc-stone group-has-[[data-state=unchecked]]/ojt:text-secondary-foreground"
                    >
                      3rd Year
                    </span>
                    <Switch
                      name="ojtStartYear"
                      value="4"
                      checked={program.ojtStartYear === 4}
                      class="data-unchecked:bg-lcc-terracotta"
                      aria-label="OJT starts in 4th year"
                    />
                    <span
                      class="text-xs text-lcc-stone group-has-[[data-state=checked]]/ojt:text-foreground"
                    >
                      4th Year
                    </span>
                  </div>
                  <Button type="submit" size="sm">Save</Button>
                </form>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="border-t border-lcc-line px-5 py-4 text-xs leading-5 text-lcc-stone">
      Civil Engineering starts in 3rd year. All other programs start in 4th year. Change the value any time.
    </p>
  </Panel>
</div>
