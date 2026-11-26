<script lang="ts">
  import { Banner, EmptyState, PageHeader } from "#lib/components/app/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { formatCount } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Section courses · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="The section courses that your adviser account holds for the current term."
    title="Section courses"
  />

  {#if !data.sections.ok}
    <Banner
      description={data.sections.failure.message}
      title="The section courses are not available"
      tone="warning"
    />
  {:else if data.sections.value.length === 0}
    <EmptyState
      description="The Admin assigns a section course to your account."
      title="No section course yet"
    />
  {:else}
    <div class="grid gap-3">
      {#each data.sections.value as section (section.id)}
        <Card>
          <CardHeader class="gap-1">
            <CardTitle class="text-base font-semibold">{section.code}</CardTitle>
            <CardDescription>
              {section.programCode} · {section.termCode} · {section.adviserName ?? "Adviser not named"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p class="text-[13px] text-muted-foreground">
              {formatCount(section.studentCount, "student")}
            </p>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
