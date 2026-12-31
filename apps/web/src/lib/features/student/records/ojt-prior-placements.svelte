<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate, formatStudentMinutes } from "#lib/features/student/format.ts";

	import { ojtPlacementTone } from "./display.ts";
	import type { OjtPlacementRecordRowView } from "./types.ts";

	interface Props {
		priorPlacements: OjtPlacementRecordRowView[];
	}

	let { priorPlacements }: Props = $props();
</script>

<section
	class="rounded-xl border border-border bg-card"
	aria-labelledby="ojt-prior-placements-heading"
>
	<div class="px-4 py-4 sm:px-5">
		<h2 id="ojt-prior-placements-heading" class="text-lg font-semibold">
			Prior and historical placements
		</h2>
		<p class="mt-0.5 text-sm text-muted-foreground">
			Other placement records for this student. Open a record to review its own
			approved hours, carry-over and changes.
		</p>
	</div>

	{#if priorPlacements.length === 0}
		<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
			No other placements are recorded.
		</p>
	{:else}
		<ul class="divide-y divide-border border-t border-border">
			{#each priorPlacements as placement (placement.slug)}
				<li>
					<a
						href={resolve(toAppPath(placement.href))}
						class="flex min-h-11 flex-col gap-2 px-4 py-4 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
					>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="min-w-0">
								<p class="text-sm font-medium break-words text-foreground">
									{placement.companyName}
								</p>
								<p class="mt-0.5 text-xs break-words text-muted-foreground">
									{placement.positionTitle}
								</p>
							</div>
							<StatusBadge
								label={placement.statusLabel}
								tone={ojtPlacementTone(placement.statusKey)}
							/>
						</div>
						<p class="text-xs break-words text-muted-foreground">
							Official dates: {formatStudentDate(placement.officialStartDate)} to
							{formatStudentDate(placement.officialCompletionDate)}
						</p>
						<p class="text-xs text-muted-foreground">
							Official hours:
							<span class="font-mono font-medium text-foreground">
								{formatStudentMinutes(placement.hours.officialMinutes)}
							</span>
							{#if placement.hours.targetMinutes !== null}
								of {formatStudentMinutes(placement.hours.targetMinutes)}
							{/if}
							· Carry-over
							<span class="font-mono font-medium text-foreground">
								{formatStudentMinutes(placement.hours.carryOverMinutes)}
							</span>
						</p>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>
