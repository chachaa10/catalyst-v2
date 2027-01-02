<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import {
		formatStudentDate,
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";
	import type { SchedulePageItem } from "#lib/features/student/placement/schedule-types.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const kindLabels: Record<SchedulePageItem["kind"], string> = {
		next_step: "Interview or next step",
		offer_deadline: "Offer deadline",
		placement_end: "Placement end",
		placement_start: "Placement start",
		requirement_deadline: "Requirement deadline",
		weekly_report: "Weekly report",
	};

	const kindActions: Record<SchedulePageItem["kind"], string> = {
		next_step: "View application",
		offer_deadline: "Review offer",
		placement_end: "View placement",
		placement_start: "View placement",
		requirement_deadline: "View requirement",
		weekly_report: "Open weekly report",
	};

	const when = (item: SchedulePageItem) =>
		item.allDay ? formatStudentDate(item.at) : formatStudentDateTime(item.at);
</script>

<svelte:head>
	<title>Schedule · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Schedule"
		description="Upcoming dates for your placement, requirements and applications."
	/>

	{#if loaded.schedule.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your schedule"
			description={loaded.schedule.message}
			href="/student/schedule"
			actionLabel="Try again"
		/>
	{:else if loaded.schedule.value.items.length === 0}
		<FeedbackState
			kind="empty"
			title="Nothing scheduled yet"
			description="Upcoming placement dates, requirement deadlines and application steps will appear here."
		/>
		<div class="flex flex-wrap gap-2">
			<Button href="/student/requirements" variant="outline" class="min-h-11">
				Requirements
			</Button>
			<Button href="/student/applications" variant="outline" class="min-h-11">
				My applications
			</Button>
		</div>
	{:else}
		<ol class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
			{#each loaded.schedule.value.items as item (item.id)}
				<li
					class="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
				>
					<div class="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:gap-4">
						<time
							class="shrink-0 font-mono text-sm font-medium text-foreground sm:w-40"
							datetime={item.at}
						>
							{when(item)}
						</time>
						<div class="min-w-0">
							<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
								{kindLabels[item.kind]}
							</p>
							<p class="mt-0.5 text-sm font-medium break-words">
								{item.title}
							</p>
							<p class="text-sm text-muted-foreground break-words">
								{item.detail}
							</p>
						</div>
					</div>
					<Button
						href={item.href}
						variant="outline"
						size="sm"
						class="shrink-0 self-start"
					>
						{kindActions[item.kind]}
					</Button>
				</li>
			{/each}
		</ol>
	{/if}
</div>
