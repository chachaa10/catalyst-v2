<script lang="ts">
  import Button from "#lib/ui/button.svelte";
  import { checkboxClass } from "#lib/ui/controls.ts";
  import Notice from "#lib/ui/notice.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
  import { formatStatus } from "#lib/admin/format.ts";

  const { data, form } = $props();

  const resourceLabels: Record<string, string> = {
    catalog: "Catalog",
    permissions: "Permissions",
    "section-courses": "Section courses",
    sections: "Sections",
    terms: "Terms",
  };

  const actionLabels: Record<string, string> = {
    read: "Read",
    write: "Write",
  };

  const granted = $derived(
    new Set(
      data.grants
        .filter((grant) => grant.allowed)
        .map((grant) => `${grant.role}:${grant.resource}:${grant.action}`),
    ),
  );
</script>

<div class="space-y-8">
  <PageHeader
    icon="lock"
    accent="amber"
    title="Permissions"
    description="Set what each role can read and change. Changes apply to every account with the role."
  />

  {#if form?.saved === true}
    <Notice tone="success">The permissions are saved.</Notice>
  {/if}
  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  <form method="post" class="space-y-6">
    <Panel padding="none">
      <p class="border-b border-lcc-line px-5 py-2 text-xs text-lcc-stone md:hidden">
        Scroll sideways to see every role.
      </p>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[720px] text-left">
          <thead class="bg-lcc-blue-soft/30">
            <tr class="border-b border-lcc-line bg-lcc-chalk/70">
              <th class="sticky left-0 z-10 border-r border-lcc-line bg-lcc-chalk px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">
                Permission
              </th>
              {#each data.roles as role (role)}
                <th class="px-4 py-3 text-center text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">
                  {formatStatus(role)}
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each data.resources as resource (resource)}
              {#each data.actions as action (action)}
                <tr class="border-b border-lcc-line/70 last:border-0">
                  <td class="sticky left-0 border-r border-lcc-line/70 bg-lcc-paper px-5 py-3">
                    <span class="block text-sm font-semibold">{resourceLabels[resource] ?? formatStatus(resource)}</span>
                    <span class="text-xs text-lcc-stone">{actionLabels[action] ?? formatStatus(action)}</span>
                  </td>
                  {#each data.roles as role (role)}
                    <td class="px-4 py-3 text-center">
                      <input
                        class={checkboxClass}
                        type="checkbox"
                        name="grant:{role}:{resource}:{action}"
                        checked={granted.has(`${role}:${resource}:${action}`)}
                        aria-label="{formatStatus(role)} can {actionLabels[action] ?? action} {resourceLabels[resource] ?? resource}"
                      />
                    </td>
                  {/each}
                </tr>
              {/each}
            {/each}
          </tbody>
        </table>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-lcc-line px-5 py-4">
        <p class="max-w-[60ch] text-xs leading-5 text-lcc-stone">
          Each save replaces the full matrix. Review every role before you save.
        </p>
        <Button type="submit">Save permissions</Button>
      </div>
    </Panel>
  </form>
</div>
