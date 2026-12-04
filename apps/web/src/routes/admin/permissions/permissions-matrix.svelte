<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { onMount, untrack } from "svelte";

  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import { feedback } from "#lib/feedback/register.ts";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import {
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "#lib/components/ui/table/index.js";

  import type { GroupView } from "./groups.js";
  import { allowedKeys, title } from "./groups.js";
  import type { PermissionScope, WriteResult } from "./query.js";
  import { permissionGroupOptions, writePermissionGroup } from "./query.js";
  import { matrixFormSchema } from "./schema.js";

  import type { PageProps } from "./$types";

  let {
    canUpdate,
    form,
    onPendingChange,
    pending,
    scope,
    view,
  }: {
    canUpdate: boolean;
    form: PageProps["form"];
    onPendingChange: (cells: string[]) => void;
    pending: string[];
    scope: PermissionScope;
    view: GroupView;
  } = $props();

  const client = useQueryClient();

  const options = $derived(
    permissionGroupOptions(client, scope, view.group, view)
  );

  const query = createQuery(() => options);
  const confirmed = $derived(query.data ?? view);

  const unchangedText = "No permissions changed.";
  const savedText = feedback.saveMatrix.success;

  const initialFailure = untrack(() =>
    form?.status === "failure" ? form : null
  );

  const initialOutcome = untrack(() =>
    form?.status === "changed" || form?.status === "unchanged" ? form : null
  );

  const initialNotice = (() => {
    if (!initialOutcome) {
      return "";
    }

    return initialOutcome.status === "changed" ? savedText : unchangedText;
  })();

  const writeResultOf = (
    value: Awaited<ReturnType<typeof writePermissionGroup>>,
    group: string,
    cells: string[]
  ) => {
    if ("result" in value && value.result !== undefined) {
      return { ok: true, result: value.result } satisfies WriteResult;
    }

    if (
      "failure" in value &&
      value.failure !== undefined &&
      value.failure.status === "failure"
    ) {
      return {
        ok: false,
        failure: {
          error: value.failure.error,
          group: value.failure.group,
          status: "failure",
          values: value.failure.values,
        },
      } satisfies WriteResult;
    }

    return {
      ok: false,
      failure: {
        error: "Could not save the permission change. Try again.",
        group,
        status: "failure",
        values: cells,
      },
    } satisfies WriteResult;
  };

  let status = $state(initialNotice);

  let failure = $state<string | null>(
    initialFailure ? initialFailure.error : null
  );

  let notice = $state(initialNotice);
  let wanted = $state<string[]>(untrack(() => initialFailure?.values ?? pending));
  let search = $state("");
  let hydrated = $state(false);

  onMount(() => {
    hydrated = true;
  });

  const matrixForm = createForm(() => ({
    defaultValues: {
      cells: untrack(() => initialFailure?.values ?? pending),
      group: view.param,
    },
    onSubmit: async ({ formApi, value }) => {
      failure = null;
      notice = "";
      status = "Saving permission changes…";

      const result = writeResultOf(
        await writePermissionGroup(
          client,
          options,
          scope,
          view.group,
          value.cells
        ),
        view.param,
        value.cells
      );

      if (!result.ok) {
        const next = allowedKeys(confirmed.cells);
        wanted = next;
        formApi.setFieldValue("cells", next);
        onPendingChange(next);
        failure = result.failure.error;
        status = "";

        return;
      }

      const { allowed, status: outcome } = result.result;
      wanted = allowed;
      onPendingChange(allowed);
      formApi.reset({ cells: allowed, group: view.param });
      status = outcome === "changed" ? savedText : unchangedText;
      notice = status;
    },
    onSubmitInvalid: () => {
      failure = "Choose a permission group before you save.";
      status = "";
    },
    validators: { onSubmit: matrixFormSchema },
  }));

  const isSubmitting = matrixForm.useSelector((state) => state.isSubmitting);

  const confirmedSet = $derived(
    new Set(
      confirmed.cells.filter((cell) => cell.allowed).map((cell) => cell.key)
    )
  );

  const dirty = $derived.by(() => {
    const keys = new Set(wanted);

    return (
      keys.size !== confirmedSet.size ||
      [...keys].some((key) => !confirmedSet.has(key))
    );
  });

  const pendingCount = $derived(
    wanted.filter((key) => !confirmedSet.has(key)).length +
      [...confirmedSet].filter((key) => !wanted.includes(key)).length
  );

  const toggle = (key: string) => {
    const next = wanted.includes(key)
      ? wanted.filter((value) => value !== key)
      : [...wanted, key];

    wanted = next;
    matrixForm.setFieldValue("cells", next);
    onPendingChange(next);
    status = "";
    failure = null;
    notice = "";
  };

  const discard = () => {
    const next = allowedKeys(confirmed.cells);
    wanted = next;
    matrixForm.setFieldValue("cells", next);
    onPendingChange(next);
    status = "";
    failure = null;
    notice = "";
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();

    if (!canUpdate || isSubmitting.current) {
      return;
    }

    void matrixForm.handleSubmit();
  };

  const rows = $derived(confirmed.rows);
  const columns = $derived(confirmed.columns);

  const filteredRows = $derived.by(() => {
    const term = search.trim().toLowerCase();

    return term ? rows.filter((row) => row.key.includes(term)) : rows;
  });

  const roleLabel = (role: string) => title(role);
</script>

<section
  aria-labelledby="matrix-group-title"
  class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5"
>
  <header class="grid gap-1">
    <h2 class="text-xl leading-snug font-semibold" id="matrix-group-title">
      {view.label}
    </h2>
    <p class="max-w-prose text-sm text-muted-foreground">
      Changes stay pending until you save. {view.allowed} of {view.total}
      permissions are allowed.
    </p>
  </header>

  <div class="flex flex-wrap items-end justify-between gap-3">
    <Input
      aria-label="Search permissions"
      class="h-11 w-full sm:w-72"
      id="matrix-search"
      placeholder="Resource or action"
      type="search"
      bind:value={search}
    />
    <div class="flex items-center gap-3">
      <span class="text-sm text-muted-foreground tabular-nums">
        {pendingCount} pending · {filteredRows.length} of {rows.length} rows
      </span>
      {#if dirty && canUpdate}
        <Button onclick={discard} type="button" variant="ghost">Discard</Button>
      {/if}
    </div>
  </div>

  <form
    action={`?view=${encodeURIComponent(view.param)}&/save`}
    aria-busy={isSubmitting.current}
    aria-labelledby="matrix-group-title"
    method="post"
    novalidate
    onsubmit={submit}
  >
    <input name="group" type="hidden" value={view.param} />
    <input name="assignment" type="hidden" value={scope.assignmentId} />

    <div class="overflow-x-auto overflow-y-hidden rounded-lg border border-border">
      <Table class="w-max min-w-full table-fixed">
        <TableCaption class="sr-only">Permissions in {view.label}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead class="min-w-40 px-4" scope="col">Permission</TableHead>
            {#each columns as column (column.key)}
              <TableHead class="w-24 text-center whitespace-normal" scope="col">
                {column.label}
              </TableHead>
            {/each}
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each filteredRows as row (row.key)}
            <TableRow>
              <TableHead class="px-4 py-2 font-medium" scope="row">
                {row.label}
              </TableHead>
              {#each columns as column (column.key)}
                <TableCell class="p-2 text-center">
                  {@const cell = row.cells.find(
                    (entry) =>
                      view.group.kind === "resource"
                        ? entry.role === column.key
                        : entry.action === column.key
                  )}
                  {#if cell}
                    
                    <Checkbox
                      aria-label={`${cell.resource} ${cell.action} for ${roleLabel(cell.role)}`}
                      checked={wanted.includes(cell.key)}
                      class="size-5 cursor-pointer rounded-[4px] border-border bg-card accent-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!canUpdate || isSubmitting.current}
                      name="cells"
                      value={cell.key}
                      onCheckedChange={() => toggle(cell.key)}
                    />
                  {/if}
                </TableCell>
              {/each}
            </TableRow>
          {/each}
          {#if filteredRows.length === 0}
            <TableRow>
              <TableCell
                class="px-4 py-8 text-center text-sm text-muted-foreground"
                colspan={columns.length + 1}
              >
                No permission matches this search.
              </TableCell>
            </TableRow>
          {/if}
        </TableBody>
      </Table>
    </div>

    {#if canUpdate}
      <div
        class="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3"
      >
        <Button
          class="min-h-11"
          disabled={!canUpdate || (hydrated && !dirty) || isSubmitting.current}
          type="submit"
        >
          {isSubmitting.current ? "Saving..." : "Save changes"}
        </Button>
      </div>
    {/if}
  </form>
</section>

<div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">
  {status}
</div>
{#if failure}
  <p class="text-sm text-destructive" role="alert">{failure}</p>
{/if}
{#if query.isRefetchError}
  <p class="text-sm text-destructive" role="alert">
    The permission group could not refresh. Reopen the matrix to check its saved values.
  </p>
{/if}
<ActionFeedback notice={notice} />
