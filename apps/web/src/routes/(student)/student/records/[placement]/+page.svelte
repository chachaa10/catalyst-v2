<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import PrinterIcon from "@hugeicons/core-free-icons/PrinterIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.js";
	import { cn } from "#lib/utils.js";
	import CompletionSummary from "#lib/features/student/records/completion-summary.svelte";
	import OjtCarryOvers from "#lib/features/student/records/ojt-carry-overs.svelte";
	import OjtCertificate from "#lib/features/student/records/ojt-certificate.svelte";
	import OjtChanges from "#lib/features/student/records/ojt-changes.svelte";
	import OjtCorrections from "#lib/features/student/records/ojt-corrections.svelte";
	import OjtFinalEvidence from "#lib/features/student/records/ojt-final-evidence.svelte";
	import OjtPlacementFacts from "#lib/features/student/records/ojt-placement-facts.svelte";
	import OjtPriorPlacements from "#lib/features/student/records/ojt-prior-placements.svelte";
	import OjtSignedFiles from "#lib/features/student/records/ojt-signed-files.svelte";
	import OjtTimeRecordRow from "#lib/features/student/records/ojt-time-record-row.svelte";
	import OjtWeeklyBreakdown from "#lib/features/student/records/ojt-weekly-breakdown.svelte";
	import WorkRecordLinks from "#lib/features/student/records/work-record-links.svelte";
	import PlacementHours from "#lib/features/student/placement/placement-hours.svelte";
	import PageHeader from "#lib/features/student/components/page-header.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const view = $derived(
		data.result.kind === "ready" ? data.result.value : null
	);
</script>

<svelte:head>
	<title>{view ? `${view.placement.companyName} · OJT records` : "OJT records"} · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.result.kind === "error"}
		<PageHeader
			title="OJT records"
			description="Official hours, completion, carry-over and source records."
		>
			<Button href="/student/records" variant="outline" class="min-h-11">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
				Back to OJT records
			</Button>
		</PageHeader>
		<FeedbackState
			kind="error"
			title="We could not load this placement record"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if view}
		<PageHeader
			title={view.placement.companyName}
			description={`${view.placement.positionTitle} · ${view.placement.statusLabel} · ${view.placement.sourceLabel}`}
		>
			<Button href="/student/records" variant="outline" class="min-h-11">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
				Back to OJT records
			</Button>
			<Button
				href={view.exportCsvHref}
				variant="outline"
				class="min-h-11"
				aria-label={`Download OJT summary CSV for ${view.placement.companyName}`}
			>
				<HugeiconsIcon icon={Download01Icon} class="size-4" aria-hidden="true" />
				Download summary (CSV)
			</Button>
			<a
				href={resolve(toAppPath(view.exportPrintHref))}
				target="_blank"
				rel="noreferrer"
				class={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
				aria-label={`Open print-friendly OJT summary for ${view.placement.companyName}`}
			>
				<HugeiconsIcon icon={PrinterIcon} class="size-4" aria-hidden="true" />
				Print summary
			</a>
		</PageHeader>

		{#if view.readOnlyNote}
			<p
				role="status"
				class="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm font-medium break-words text-foreground"
			>
				{view.readOnlyNote}
			</p>
		{/if}

		<OjtPlacementFacts {view} />
		<PlacementHours hours={view.hours} />
		<WorkRecordLinks placementSlug={view.placement.slug} />
		<CompletionSummary
			completion={view.completion}
			statusKey={view.placement.statusKey}
		/>
		<OjtCertificate certificate={view.certificate} receipt={view.certificateReceipt} />
		<OjtFinalEvidence finalEvidence={view.finalEvidence} />
		<OjtSignedFiles signedFiles={view.signedFiles} />
		<OjtWeeklyBreakdown weeks={view.weeks} />

		<section
			class="rounded-xl border border-border bg-card"
			aria-labelledby="ojt-daily-records-heading"
		>
			<div class="flex flex-wrap items-start justify-between gap-2 px-4 py-4 sm:px-5">
				<div>
					<h2 id="ojt-daily-records-heading" class="text-lg font-semibold">
						Daily time records
					</h2>
					<p class="mt-0.5 text-sm text-muted-foreground">
						All recorded work days for this placement, newest first. Only
						approved records count toward official hours.
					</p>
				</div>
				<span class="shrink-0 font-mono text-xs text-muted-foreground">
					{view.dailyRecords.length}
					{view.dailyRecords.length === 1 ? "record" : "records"}
				</span>
			</div>
			{#if view.dailyRecords.length === 0}
				<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
					No time records have been recorded for this placement yet.
				</p>
			{:else}
				<ul class="divide-y divide-border border-t border-border">
					{#each view.dailyRecords as record (record.id)}
						<OjtTimeRecordRow {record} />
					{/each}
				</ul>
			{/if}
		</section>

		<OjtCorrections corrections={view.corrections} />
		<OjtCarryOvers
			carryOverMinutes={view.hours.carryOverMinutes}
			carryOvers={view.carryOvers}
		/>
		<OjtPriorPlacements priorPlacements={view.priorPlacements} />
		<OjtChanges changes={view.changes} />
	{/if}
</div>
