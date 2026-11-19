<script lang="ts">
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { Banner, PageHeader } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Checkbox } from "#lib/components/ui/checkbox/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "#lib/components/ui/table/index.js"
  import { feedback } from "#lib/feedback/register.ts"
  import { cn } from "#lib/utils.js"
  import type { PageProps } from "./$types"
  import { matrixFormSchema } from "./schema.js"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, { validators: zod4Client(matrixFormSchema) })
  )
  const { form: cells, enhance, message, submitting } = superform

  let phoneRole = $state(untrack(() => data.roles.at(-1) ?? ""))
  let toggleNote = $state("")

  const saved = $derived(form && "saved" in form ? form.saved : false)

  const announcement = $derived.by(() => {
    if (saved) {
      return feedback.saveMatrix.announce
    }
    if ($message) {
      return $message
    }
    return toggleNote
  })

  const roleLabel = (role: string) =>
    role.charAt(0).toUpperCase() + role.slice(1)

  const isOn = (value: string) => $cells.cells.includes(value)

  const toggle = (value: string, on: boolean) => {
    $cells.cells = on
      ? [...$cells.cells, value]
      : $cells.cells.filter((cell) => cell !== value)
    const [role = "", resource = "", action = ""] = value.split(":")
    toggleNote = `${resource}: ${action} for ${roleLabel(role)} is ${on ? "on" : "off"}.`
  }
</script>

<div class="space-y-6">
  <PageHeader
    title="Permission matrix"
    description="Every role, resource, and action cell. The admin keeps the account and permission grants, or the school locks itself out."
  >
    {#snippet actions()}
      {#if data.canUpdate}
        <Button type="submit" form="permission-matrix" disabled={$submitting}>
          {$submitting ? "Saving..." : "Save changes"}
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  {#if saved}
    <Banner tone="success" description={feedback.saveMatrix.success} />
  {:else if $message}
    <Banner tone="error" description={$message} />
  {/if}

  <p role="status" class="sr-only">{announcement}</p>

  <div
    class="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
  >
    <p class="text-[13px] text-muted-foreground">
      Each save replaces the full matrix. Review every role before you save.
    </p>
    <label class="flex items-center gap-2 text-sm md:hidden">
      <span class="text-muted-foreground">Role</span>
      <NativeSelect aria-label="Show one role" bind:value={phoneRole} class="w-36">
        {#each data.roles as role (role)}
          <option value={role}>{roleLabel(role)}</option>
        {/each}
      </NativeSelect>
    </label>
  </div>

  <form id="permission-matrix" method="post" use:enhance>
    {#each $cells.cells as value (value)}
      <input type="hidden" name="cells" value={value} />
    {/each}

    <div class="overflow-x-auto rounded-xl border border-border bg-card">
      <Table class="min-w-[720px] md:min-w-[880px]">
        <TableHeader>
          <TableRow>
            <TableHead class="sticky left-0 z-10 bg-table-head">Permission</TableHead>
            {#each data.roles as role (role)}
              <TableHead
                class={cn(
                  "text-center",
                  role !== phoneRole && "hidden md:table-cell"
                )}
              >
                {roleLabel(role)}
              </TableHead>
            {/each}
          </TableRow>
        </TableHeader>

        <TableBody>
          {#each data.rows as row (row.key)}
            <TableRow>
              <TableCell class="sticky left-0 z-10 bg-card">
                <span class="block font-medium text-foreground">
                  {row.resource}
                </span>
                <span class="text-[13px] text-muted-foreground">
                  {row.action}
                </span>
              </TableCell>

              {#each row.cells as cell, index (cell.value)}
                <TableCell
                  class={cn(
                    "text-center",
                    data.roles[index] !== phoneRole && "hidden md:table-cell"
                  )}
                >
                  <div class="flex justify-center">
                    <Checkbox
                      checked={isOn(cell.value)}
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
        </TableBody>
      </Table>
    </div>

    {#if data.canUpdate}
      <div class="mt-4 flex justify-end md:hidden">
        <Button type="submit" disabled={$submitting}>
          {$submitting ? "Saving..." : "Save changes"}
        </Button>
      </div>
    {/if}
  </form>
</div>
