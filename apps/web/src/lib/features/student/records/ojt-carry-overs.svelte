<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDateTime, formatStudentMinutes } from "#lib/features/student/format.ts";

	import { ojtRequestStatusTone } from "./display.ts";
	import type { OjtCarryOverView } from "./types.ts";

	interface Props {
		carryOverMinutes: number;
		carryOvers: OjtCarryOverView[];
	}

	let { carryOverMinutes, carryOvers }: Props = $props();
</script>

<section
	class="rounded-xl border border-border bg-card"
	aria-labelledby="ojt-carry-over-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-2 px-4 py-4 sm:px-5">
		<div>
			<h2 id="ojt-carry-over-heading" class="text-lg font-semibold">
				Carry-over
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Authorized carry-over is counted once in official hours. Each entry
				links to the related placement record.
			</p>
		</div>
		<span class="shrink-0 font-mono text-xs text-muted-foreground">
			{formatStudentMinutes(carryOverMinutes)} counted
		</span>
	</div>

	{#if carryOvers.length === 0}
		<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
			No carry-over is counted for this placement.
		</p>
	{:else}
		<ul class="divide-y divide-border border-t border-border">
			{#each carryOvers as carryOver (carryOver.key)}
				<li class="flex flex-col gap-2 px-4 py-4 sm:px-5">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="min-w-0">
							<p class="font-mono text-sm font-semibold text-foreground">
								{formatStudentMinutes(carryOver.minutes)}
							</p>
							<p class="mt-0.5 text-xs text-muted-foreground">
								{carryOver.direction === "in"
									? "Into this placement · counted once here"
									: "Out of this placement · counted on the destination placement"}
							</p>
						</div>
						<StatusBadge
							label={carryOver.statusLabel}
							tone={ojtRequestStatusTone(carryOver.statusLabel)}
						/>
					</div>

					{#if carryOver.relatedPlacement}
						<p class="text-sm break-words text-foreground">
							{#if carryOver.direction === "in"}
								From
							{:else}
								To
							{/if}
							<a
								href={resolve(toAppPath(carryOver.relatedPlacement.href))}
								class="font-medium text-primary underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
							>
								{carryOver.relatedPlacement.companyName} · {carryOver.relatedPlacement.positionTitle}
							</a>
						</p>
					{:else}
						<p class="text-sm break-words text-muted-foreground">
							The source placement record is not linked.
						</p>
					{/if}

					<p class="text-xs break-words text-muted-foreground">
						{#if carryOver.requestLabel}
							{carryOver.requestLabel} request
						{:else}
							Placement carry-over record
						{/if}
						{#if carryOver.decidedAt}
							· Decided {formatStudentDateTime(carryOver.decidedAt)}
						{/if}
						· Reviewer: {carryOver.reviewerName ?? "Not recorded"}
					</p>

					{#if carryOver.reason}
						<p
							class="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-5 break-words text-muted-foreground"
						>
							Reason: {carryOver.reason}
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
