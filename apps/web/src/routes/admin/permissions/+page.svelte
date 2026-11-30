<script lang="ts">
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { LiveRegion, PageHeader } from "#lib/components/app/index.js"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Checkbox } from "#lib/components/ui/checkbox/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js"
  import {
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "#lib/components/ui/table/index.js"
  import { cn } from "#lib/utils.js"
  import type { PageProps } from "./$types"
  import { matrixFormSchema } from "./schema.js"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, {
      validationMethod: "onblur",
      validators: zod4Client(matrixFormSchema),
    })
  )
  const { form: cells, enhance, message, submitting, tainted } = superform

  let phoneRole = $state(untrack(() => data.roles.at(-1) ?? ""))
  let query = $state("")
  let toggleNote = $state("")

  const savedResult = $derived(
    !$tainted && form && "saved" in form ? form.saved : false
  )
  const canSave = $derived(Boolean(data.canUpdate && $tainted))

  /** The page holds the saved matrix, so the save answers next to the line. */
  let saved = $state(false)

  /** The note clears after three seconds. An edit clears it sooner. */
  $effect(() => {
    if (!savedResult) {
      saved = false
      return
    }
    saved = true
    const timer = setTimeout(() => {
      saved = false
    }, 3000)
    return () => {
      clearTimeout(timer)
    }
  })

  const announcement = $derived($tainted ? toggleNote : "")

  const roleLabel = (role: string) =>
    role.charAt(0).toUpperCase() + role.slice(1)

  const filteredRows = $derived.by(() => {
    const term = query.trim().toLowerCase()
    if (term === "") {
      return data.rows
    }
    return data.rows.filter((row) =>
      `${row.resource} ${row.action}`.toLowerCase().includes(term)
    )
  })

  const isOn = (value: string) => $cells.cells.includes(value)

  const toggle = (value: string, on: boolean) => {
    $cells.cells = on
      ? [...$cells.cells, value]
      : $cells.cells.filter((cell) => cell !== value)
    const [role = "", resource = "", action = ""] = value.split(":")
    toggleNote = `${resource}: ${action} for ${roleLabel(role)} is ${on ? "on" : "off"}.`
  }
</script>

<div class="grid gap-8">
  <PageHeader
    title="Permission matrix"
    description="Review which actions each role can take. Keep the admin grants needed to manage accounts and permissions."
  >
    {#snippet actions()}
      {#if data.canUpdate}
        <div class="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          {#if !$tainted}
            <span class="text-sm text-muted-foreground">No unsaved changes.</span>
            {#if saved}
              <p class="text-sm font-medium text-success-ink" role="status">
                Saved.
              </p>
            {/if}
          {/if}
          <Button
            class="min-h-11"
            type="submit"
            form="permission-matrix"
            disabled={!canSave || $submitting}
            title={!$tainted ? "No unsaved changes" : undefined}
          >
            {$submitting ? "Saving..." : "Save changes"}
          </Button>
        </div>
      {/if}
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />
  <ActionFeedback message={$message} />

  <div
    class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-5"
  >
    <div>
      <h2 id="matrix-heading" class="text-lg font-semibold text-foreground">Grants by role</h2>
      <p class="mt-1 text-sm text-muted-foreground">
        {data.canUpdate ? "Checked permissions are allowed. Saving replaces the full matrix." : "Checked permissions are allowed. You can view but not edit this matrix."}
      </p>
      <p class="mt-1 text-sm text-muted-foreground tabular-nums">
        {filteredRows.length} of {data.rows.length} permissions.
      </p>
    </div>
    <div class="grid gap-3 sm:flex sm:items-end">
      <div class="grid gap-2">
        <Label for="matrix-search">Search permissions</Label>
        <Input
          class="h-12 w-full sm:w-64"
          id="matrix-search"
          placeholder="Resource or action"
          type="search"
          bind:value={query}
        />
      </div>
      <div class="grid gap-2 xl:hidden">
        <Label for="matrix-role">Show role</Label>
        <NativeSelect id="matrix-role" bind:value={phoneRole} class="h-12 w-full sm:w-48 [&_select]:h-12">
          {#each data.roles as role (role)}
            <NativeSelectOption value={role}>{roleLabel(role)}</NativeSelectOption>
          {/each}
        </NativeSelect>
      </div>
    </div>
  </div>

  <form aria-labelledby="matrix-heading" aria-busy={$submitting} id="permission-matrix" method="post" use:enhance>
    {#each $cells.cells as value (value)}
      <input type="hidden" name="cells" value={value} />
    {/each}

    <div class="overflow-hidden rounded-xl border border-border bg-card">
      <Table class="table-fixed">
        <TableCaption class="sr-only">Permissions by action and role</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead class="w-2/3 px-4 xl:w-1/4" scope="col">Permission</TableHead>
            {#each data.roles as role (role)}
              <TableHead
                scope="col"
                class={cn(
                  "text-center whitespace-normal",
                  role !== phoneRole && "hidden xl:table-cell"
                )}
              >
                {roleLabel(role)}
              </TableHead>
            {/each}
          </TableRow>
        </TableHeader>

        <TableBody>
          {#each filteredRows as row (row.key)}
            <TableRow>
              <TableHead class="h-auto px-4 py-3 whitespace-normal" scope="row">
                <span class="block font-medium capitalize wrap-break-word text-foreground">
                  {row.resource}
                </span>
                <span class="text-[13px] capitalize text-muted-foreground">
                  {row.action}
                </span>
              </TableHead>

              {#each row.cells as cell, index (cell.value)}
                <TableCell
                  class={cn(
                    "text-center",
                    data.roles[index] !== phoneRole && "hidden xl:table-cell"
                  )}
                >
                  <div class="flex justify-center">
                    <Checkbox
                      checked={isOn(cell.value)}
                      class="size-6"
                      disabled={!data.canUpdate}
                      aria-label={`${row.resource} ${row.action} for ${roleLabel(data.roles[index] ?? "")}`}
                      onCheckedChange={(checked) =>
                        toggle(cell.value, checked === true)}
                    />
                  </div>
                </TableCell>
              {/each}
            </TableRow>
          {/each}
          {#if filteredRows.length === 0}
            <TableRow>
              <TableCell class="px-4 py-8 text-center text-sm text-muted-foreground" colspan={data.roles.length + 1}>
                No permission matches this search.
              </TableCell>
            </TableRow>
          {/if}
        </TableBody>
      </Table>
    </div>

    {#if data.canUpdate && $tainted}
      <div class="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
        <Button class="min-h-11" type="submit" disabled={$submitting}>
          {$submitting ? "Saving..." : "Save changes"}
        </Button>
      </div>
    {/if}
  </form>
</div>
