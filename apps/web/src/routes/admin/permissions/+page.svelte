<script lang="ts">
  import { PageHeader } from "#lib/components/app/index.js";
  import * as Card from "#lib/components/ui/card/index.js";

  import type { GroupView } from "./groups.js";
  import { allowedKeys } from "./groups.js";
  import GroupSelector from "./group-selector.svelte";
  import MatrixView from "./permissions-matrix.svelte";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  let pending = $state<Record<string, string[]>>({});

  const view = $derived.by((): GroupView => {
    if (form?.status === "failure" && form.group === data.view.param) {
      const wanted = new Set(form.values);
      const cells = data.view.cells.map((cell) => ({
        ...cell,
        allowed: wanted.has(cell.key),
      }));
      return {
        ...data.view,
        allowed: cells.filter((cell) => cell.allowed).length,
        cells,
      };
    }
    return data.view;
  });
  const param = $derived(view.param);
  const currentPending = $derived(pending[param] ?? allowedKeys(view.cells));
  const pendingCount = $derived(
    currentPending.filter((key) => !allowedKeys(view.cells).includes(key))
      .length +
      allowedKeys(view.cells).filter((key) => !currentPending.includes(key))
        .length
  );

  const rememberPending = (cells: string[]) => {
    pending = { ...pending, [param]: cells };
  };

</script>

<svelte:head>
  <title>Permission matrix · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Review one role or resource group at a time. Keep the admin grants needed to manage accounts and permissions."
    title="Permission matrix"
  >
    {#snippet actions()}
      <span class="text-sm text-muted-foreground tabular-nums">
        {pendingCount === 0
          ? "No unsaved changes."
          : `${pendingCount} pending change${pendingCount === 1 ? "" : "s"}.`}
      </span>
    {/snippet}
  </PageHeader>

  <Card.Root class="grid gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
    <div class="grid gap-1">
      <h2 class="text-lg font-semibold" id="matrix-selector-title">Choose a group</h2>
      <p class="text-sm text-muted-foreground">
        Only the chosen role or resource loads. Pending changes stay while you switch groups.
      </p>
    </div>
    {#key data.view.param}
      <GroupSelector groups={data.groups} view={data.view.param} />
    {/key}
  </Card.Root>

  {#key param}
    <MatrixView
      canUpdate={data.canUpdate}
      {form}
      onPendingChange={rememberPending}
      pending={currentPending}
      scope={data.scope}
      {view}
    />
  {/key}
</div>
