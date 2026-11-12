<script lang="ts">
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";

  const { data } = $props();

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

<div class="space-y-8">
  <PageHeader
    icon="bar-chart"
    accent="plum"
    title="Reports"
    description="Review record sets and export the current view."
  />

  <div class="grid gap-6 md:grid-cols-2">
    {#each data.reports as report (report.slug)}
      <Panel padding="lg">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 class="text-xl font-semibold">{report.title}</h2>
            <p class="mt-2 max-w-[46ch] text-sm leading-6 text-lcc-stone">
              {descriptions[report.slug] ?? "Records for this report."}
            </p>
          </div>
          <span class="font-display text-3xl leading-none text-lcc-cobalt">
            {counts[report.slug] ?? 0}
          </span>
        </div>
        <a
          class="mt-5 inline-flex text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4 hover:text-lcc-cobalt"
          href="/admin/reports/{report.slug}"
        >
          Open report
        </a>
      </Panel>
    {/each}
  </div>
</div>
