<script lang="ts">
  import { z } from "zod";

  import { Banner, PageHeader } from "#lib/components/app/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { formatCount, formatHoursTarget } from "#lib/ojt/format.js";

  import ProgramTargetForm from "./program-target-form.svelte";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const failureSchema = z.object({
    failure: z.object({ message: z.string() }),
  });

  type ProgramResult = PageProps["data"]["programs"];

  const failureMessage = (value: ProgramResult) => {
    const parsed = failureSchema.safeParse(value);

    return parsed.success ? parsed.data.failure.message : "";
  };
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
      description={failureMessage(data.programs)}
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
            <ProgramTargetForm {program} scope={data.scope} />
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
