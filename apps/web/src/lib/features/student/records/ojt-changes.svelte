<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDateTime, formatStudentMinutes } from "#lib/features/student/format.ts";

	import { ojtRequestStatusTone } from "./display.ts";
	import type { OjtPlacementChangeView } from "./types.ts";

	interface Props {
		changes: OjtPlacementChangeView[];
	}

	let { changes }: Props = $props();

	const directionLabel = (direction: OjtPlacementChangeView["direction"]) => {
		if (direction === "into_this") {
			return "Resulted in this placement";
		}

		if (direction === "both") {
			return "Recorded on this placement and resulted in it";
		}

		return "Recorded on this placement";
	};
</script>

<section
	class="rounded-xl border border-border bg-card"
	aria-labelledby="ojt-changes-heading"
>
	<div class="px-4 py-4 sm:px-5">
		<h2 id="ojt-changes-heading" class="text-lg font-semibold">
			Placement changes
		</h2>
		<p class="mt-0.5 text-sm text-muted-foreground">
			Reviewed placement requests linked to this record. Carry-over appears
			separately above.
		</p>
	</div>

	{#if changes.length === 0}
		<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
			No placement changes recorded for this placement.
		</p>
	{:else}
		<ul class="divide-y divide-border border-t border-border">
			{#each changes as change (change.slug)}
				<li class="flex flex-col gap-2 px-4 py-4 sm:px-5">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="min-w-0">
							<p class="text-sm font-medium text-foreground">
								{change.typeLabel}
							</p>
							<p class="mt-0.5 text-xs text-muted-foreground">
								{directionLabel(change.direction)}
							</p>
						</div>
						<StatusBadge
							label={change.statusLabel}
							tone={ojtRequestStatusTone(change.statusLabel)}
						/>
					</div>

					<p class="text-sm break-words text-foreground">
						{change.reason}
					</p>

					<dl class="grid gap-2 text-xs sm:grid-cols-2">
						<div class="min-w-0">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Request placement
							</dt>
							<dd class="mt-0.5 break-words">
								<a
									href={resolve(toAppPath(change.placement.href))}
									class="font-medium text-primary underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
								>
									{change.placement.companyName} · {change.placement.positionTitle}
								</a>
							</dd>
						</div>
						{#if change.resultingPlacement}
							<div class="min-w-0">
								<dt class="font-medium tracking-wide text-muted-foreground uppercase">
									Resulting placement
								</dt>
								<dd class="mt-0.5 break-words">
									<a
										href={resolve(toAppPath(change.resultingPlacement.href))}
										class="font-medium text-primary underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
									>
										{change.resultingPlacement.companyName} · {change.resultingPlacement.positionTitle}
									</a>
								</dd>
							</div>
						{/if}
					</dl>

					<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
						{#if change.carryOverMinutesApproved !== null}
							<span class="font-mono">
								Carry-over approved: {formatStudentMinutes(change.carryOverMinutesApproved)}
							</span>
						{/if}
						{#if change.decidedAt}
							<span>Decided {formatStudentDateTime(change.decidedAt)}</span>
						{/if}
						{#if change.requestedByName}
							<span>Requested by {change.requestedByName}</span>
						{/if}
						{#if change.reviewerName}
							<span>Reviewed by {change.reviewerName}</span>
						{:else}
							<span>Reviewer: Not recorded</span>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>
