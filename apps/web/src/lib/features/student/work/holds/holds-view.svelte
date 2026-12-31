<script lang="ts">
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import {
		formatStudentDate,
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";

	import type { HoldsPageView } from "./types.ts";

	interface Props {
		placementSlug: string;
		view: HoldsPageView;
	}

	let { view }: Props = $props();
</script>

<div class="flex flex-col gap-6">
	<section
		class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
		aria-labelledby="holds-placement-heading"
	>
		<div class="min-w-0">
			<h2 id="holds-placement-heading" class="text-lg font-semibold break-words">
				{view.companyName}
			</h2>
			<p class="mt-0.5 text-sm break-words text-foreground">
				{view.positionTitle}
			</p>
		</div>

		{#if view.activeCount > 0}
			<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink">
				<HugeiconsIcon icon={TriangleAlertIcon} aria-hidden="true" />
				<Alert.Title>A formal hold is active</Alert.Title>
				<Alert.Description class="break-words text-foreground/80">
					Attendance and weekly work records are blocked only on the restricted
					dates. Prior approved credit stays visible.
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if !view.canRecord && view.blockedReason}
			<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Work recording is currently blocked</Alert.Title>
				<Alert.Description class="break-words text-foreground/80">
					{view.blockedReason}
				</Alert.Description>
			</Alert.Root>
		{/if}
	</section>

	{#if view.holds.length === 0}
		<FeedbackState
			kind="empty"
			title="No formal holds recorded"
			description="Your placement has no school or company restriction on record. Ordinary absence is not a hold."
			href="/student/placement"
			actionLabel="Open My placement"
		/>
	{:else}
		<section class="flex flex-col gap-4" aria-labelledby="holds-list-heading">
			<div>
				<h2 id="holds-list-heading" class="text-lg font-semibold">
					Hold records
				</h2>
				<p class="mt-0.5 text-sm text-muted-foreground">Newest first.</p>
			</div>

			<ul class="flex flex-col gap-4">
				{#each view.holds as hold (hold.key)}
					<li class="rounded-xl border border-border bg-card p-4 sm:p-5">
						<div class="flex flex-wrap items-center gap-2">
							<StatusBadge
								label={hold.active ? "Active now" : hold.statusLabel}
								tone={hold.active ? "warning" : "neutral"}
							/>
							<StatusBadge label={hold.sourceLabel} tone="neutral" />
						</div>

						<dl class="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
							<div class="min-w-0">
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Dates
								</dt>
								<dd class="mt-1 text-sm font-medium break-words">
									{formatStudentDate(hold.startsOn)} to
									{hold.endsOn === null
										? "Until released"
										: formatStudentDate(hold.endsOn)}
								</dd>
							</div>
							<div class="min-w-0 sm:col-span-2">
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Reason
								</dt>
								<dd class="mt-1 text-sm font-medium break-words">
									{hold.reason}
								</dd>
							</div>
							{#if hold.releasedAt}
								<div class="min-w-0">
									<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
										Released
									</dt>
									<dd class="mt-1 text-sm font-medium break-words">
										{formatStudentDateTime(hold.releasedAt)}
									</dd>
								</div>
							{/if}
							{#if hold.releaseReason}
								<div class="min-w-0 sm:col-span-2">
									<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
										Release reason
									</dt>
									<dd class="mt-1 text-sm font-medium break-words">
										{hold.releaseReason}
									</dd>
								</div>
							{/if}
						</dl>

						{#if hold.createdByName}
							<p class="mt-3 text-xs break-words text-muted-foreground">
								Recorded by {hold.createdByName}
							</p>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<p class="text-sm break-words text-muted-foreground">
		Only formal school or company restrictions appear here. Holds block
		attendance and new work entries on the restricted dates only.
	</p>
</div>
