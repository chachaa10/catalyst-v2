<script lang="ts">
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { formatStatus } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { checkboxClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"

  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import { grantsSchema } from "./schema.js"

  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()
  const superform = untrack(() => superForm(data.grantsForm, { validators: zod4Client(grantsSchema) }))

  const { enhance, message } = superform
</script>

<div class="space-y-8">
  <PageHeader
    icon="lock"
    accent="amber"
    title="Permissions"
    description="Set what each role can read and change. Changes apply to every account with the role."
  />

  {#if form?.success}
    <Notice tone="success">The save succeeded.</Notice>
  {/if}
  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <form novalidate method="post" use:enhance class="space-y-6">
    <Panel padding="none">
      <p class="border-b border-border px-5 py-2 text-xs text-muted-foreground md:hidden">
        Scroll sideways to see every role.
      </p>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[720px] text-left tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th
                class="sticky left-0 z-10 border-r border-lcc-line bg-lcc-chalk px-5 py-3 text-left"
              >
                Permission
              </th>

              {#each data.roles as role (role)}
                <th
                  class="px-4 py-3 text-center"
                >
                  {formatStatus(role)}
                </th>
              {/each}
            </tr>
          </thead>

          <tbody>
            {#each data.resources as resource (resource.value)}
              {#each data.actions as action (action.value)}
                <tr class="group border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                  <td
                    class="sticky left-0 border-r border-lcc-line/60 bg-background px-5 py-3 transition-colors group-hover:bg-lcc-chalk/50"
                  >
                    <span class="block text-sm font-semibold">
                      {resource.label}
                    </span>
                    <span class="text-xs text-muted-foreground">
                      {action.label}
                    </span>
                  </td>

                  {#each data.roles as role (role)}
                    <td class="px-4 py-3 text-center">
                      <input
                        class={checkboxClass}
                        type="checkbox"
                        name="grants"
                        value={`${role}:${resource.value}:${action.value}`}
                        checked={data.allowedKeys.includes(
                          `${role}:${resource.value}:${action.value}`,
                        )}
                        aria-label="{formatStatus(role)} can {action.label} {resource.label}"
                      />
                    </td>
                  {/each}
                </tr>
              {/each}
            {/each}
          </tbody>
        </table>
      </div>

      <div
        class="flex flex-wrap items-center justify-between gap-4 border-t border-border px-5 py-4"
      >
        <p class="max-w-[60ch] text-xs leading-5 text-muted-foreground">
          Each save replaces the full matrix. Review every role before you save.
        </p>
        <Button type="submit">Save permissions</Button>
      </div>
    </Panel>
  </form>
</div>
