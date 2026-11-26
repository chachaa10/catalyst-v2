<script lang="ts">
  import { enhance } from "$app/forms";

  import { Banner, PageHeader } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { formatCount, formatHoursTarget } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const hoursOf = (minutes: number | null) =>
    minutes === null ? "" : String(Math.round(minutes / 60));
</script>

<svelte:head>
  <title>Program hours target · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Enter the target that the school confirmed for the program. Do not copy the BSIS target to another program."
    title="Program hours target"
  />

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}
  {#if !data.programs.ok}
    <Banner
      description={data.programs.failure.message}
      title="The program list is not available"
      tone="warning"
    />
  {:else if data.programs.value.length === 0}
    <Banner
      description="Your adviser account holds no program. The Admin assigns the section courses first."
      tone="info"
    />
  {:else}
    <div class="grid gap-3">
      {#each data.programs.value as program (program.id)}
        <Card>
          <CardHeader class="gap-1">
            <CardTitle class="text-base font-semibold">
              {program.code} · {program.name}
            </CardTitle>
            <CardDescription>
              Current target: {formatHoursTarget(program.targetMinutes)} ·
              {formatCount(program.studentCount, "student")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action="?/save" class="flex flex-wrap items-end gap-3" method="POST" use:enhance>
              <input name="programId" type="hidden" value={program.id} />
              <div class="grid gap-1.5">
                <Label for={`hours-${program.id}`}>Target hours</Label>
                <Input
                  class="w-28"
                  id={`hours-${program.id}`}
                  max={2000}
                  min={1}
                  name="hours"
                  type="number"
                  value={hoursOf(program.targetMinutes)}
                />
              </div>
              <Button type="submit" variant="outline">Save the target</Button>
            </form>
            {#if program.targetMinutes === null}
              <p class="mt-2 text-[13px] text-muted-foreground">
                The PEF download and the final report acceptance stay closed until the target is set.
              </p>
            {/if}
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
