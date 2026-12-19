<script lang="ts">
	import { Progress } from "#lib/components/ui/progress/index.js";
	import { formatStudentMinutes } from "#lib/features/student/format.ts";

	import type { PlacementHoursView } from "./types.ts";

	interface Props {
		hours: PlacementHoursView;
	}

	let { hours }: Props = $props();

	const showProgress = $derived(
		hours.targetMinutes !== null &&
			hours.targetMinutes > 0 &&
			hours.progressPercent !== null
	);
</script>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="placement-hours-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 id="placement-hours-heading" class="text-lg font-semibold">
				Official hours
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Approved time records plus authorized carry-over.
			</p>
		</div>
		{#if showProgress}
			<p class="font-mono text-sm font-medium">
				{hours.progressPercent}% of target
			</p>
		{/if}
	</div>

	<dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Approved time records
			</dt>
			<dd class="mt-1 font-mono text-base font-semibold">
				{formatStudentMinutes(hours.approvedMinutes)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Authorized carry-over
			</dt>
			<dd class="mt-1 font-mono text-base font-semibold">
				{formatStudentMinutes(hours.carryOverMinutes)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official total
			</dt>
			<dd class="mt-1 font-mono text-xl font-semibold">
				{formatStudentMinutes(hours.officialMinutes)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Target snapshot
			</dt>
			<dd class="mt-1 font-mono text-base font-semibold">
				{hours.targetMinutes === null
					? "Not set"
					: formatStudentMinutes(hours.targetMinutes)}
			</dd>
		</div>
	</dl>

	<dl class="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Remaining
			</dt>
			<dd class="mt-1 font-mono text-base font-semibold">
				{hours.remainingMinutes === null
					? "Not set"
					: formatStudentMinutes(hours.remainingMinutes)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Excess approved
			</dt>
			<dd class="mt-1 font-mono text-base font-semibold">
				{formatStudentMinutes(hours.excessMinutes)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Pending approval (not counted)
			</dt>
			<dd class="mt-1 font-mono text-base font-semibold">
				{formatStudentMinutes(hours.pendingMinutes)}
			</dd>
		</div>
	</dl>

	{#if showProgress}
		<div class="flex flex-col gap-2">
			<Progress
				value={hours.progressPercent ?? 0}
				max={100}
				aria-label="Official hours progress"
			/>
			<p class="text-xs text-muted-foreground">
				{hours.progressPercent}% of the hours target is official. Pending time
				records are not included.
			</p>
		</div>
	{/if}

	{#if hours.targetMinutes === null}
		<p class="text-sm text-muted-foreground">
			The hours target is not set for this placement.
		</p>
	{/if}
</section>
