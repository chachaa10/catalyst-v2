<script lang="ts">
  import { PageHeader } from "#lib/components/app/index.js";
  import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const descriptions: Record<string, string> = {
    companies: "Company accounts with industry and placement counts.",
    moas: "Agreements with their active period and decision status.",
    placements: "Placement records with company, period, and status.",
    sections: "Sections with their course and student counts.",
    verification: "Cases with program, term, and decision status.",
  };

  const counts = $derived<Record<string, number>>({
    companies: data.counts.companies,
    moas: data.counts.moas,
    placements: data.counts.placements,
    sections: data.counts.sections,
    verification: data.counts.verification,
  });
</script>

<div class="space-y-6">
  <PageHeader
    description="Review record sets and export the current view."
    title="Reports"
  />

  <div class="grid gap-4 md:grid-cols-2">
    {#each data.reports as report (report.slug)}
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">{report.title}</CardTitle>
          <CardDescription class="max-w-[46ch] leading-6">
            {descriptions[report.slug] ?? "Records for this report."}
          </CardDescription>
          <CardAction>
            <span
              class="text-3xl leading-none font-semibold tabular-nums text-foreground"
            >
              {counts[report.slug] ?? 0}
            </span>
          </CardAction>
        </CardHeader>
        <CardContent>
          <a
            class="text-sm font-semibold text-primary underline-offset-4 hover:underline"
            href={`/admin/reports/${report.slug}`}
          >
            Open report
          </a>
        </CardContent>
      </Card>
    {/each}
  </div>
</div>
