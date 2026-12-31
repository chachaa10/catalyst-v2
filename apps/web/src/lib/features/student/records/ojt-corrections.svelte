<script lang="ts">
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate, formatStudentMinutes } from "#lib/features/student/format.ts";

	import { ojtTimeRecordTone } from "./display.ts";
	import type { OjtCorrectionView } from "./types.ts";

	interface Props {
		corrections: OjtCorrectionView[];
	}

	let { corrections }: Props = $props();
</script>

<section
	class="rounded-xl border border-border bg-card"
	aria-labelledby="ojt-corrections-heading"
>
	<div class="px-4 py-4 sm:px-5">
		<h2 id="ojt-corrections-heading" class="text-lg font-semibold">
			Time record corrections
		</h2>
		<p class="mt-0.5 text-sm text-muted-foreground">
			Replacement records preserve the earlier entry and the adviser note.
			Approved corrections recalculate official hours.
		</p>
	</div>

	{#if corrections.length === 0}
		<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
			No time record corrections for this placement.
		</p>
	{:else}
		<ul class="divide-y divide-border border-t border-border">
			{#each corrections as correction (correction.replacement.slug)}
				<li class="flex flex-col gap-3 px-4 py-4 sm:px-5">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="min-w-0">
							<p class="text-sm font-medium text-foreground">
								Corrected entry for {formatStudentDate(correction.replacement.workDate)}
							</p>
							<p class="mt-0.5 text-xs text-muted-foreground">
								Replacement {correction.replacement.slug}
							</p>
						</div>
						<StatusBadge
							label={correction.replacement.statusLabel}
							tone={ojtTimeRecordTone(correction.replacement.statusKey)}
						/>
					</div>

					<dl class="grid gap-3 text-xs sm:grid-cols-2">
						<div class="min-w-0 rounded-lg border border-border p-3">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Original record
							</dt>
							<dd class="mt-1 font-mono text-sm font-medium text-foreground">
								{correction.original.renderedMinutes === null
									? "Minutes not rendered"
									: formatStudentMinutes(correction.original.renderedMinutes)}
							</dd>
							<dd class="mt-0.5 text-muted-foreground break-words">
								{correction.original.slug} · {correction.original.statusLabel}
							</dd>
							{#if correction.original.reviewReason}
								<dd class="mt-1 text-muted-foreground break-words">
									Adviser note: {correction.original.reviewReason}
								</dd>
							{/if}
						</div>
						<div class="min-w-0 rounded-lg border border-border p-3">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Replacement record
							</dt>
							<dd class="mt-1 font-mono text-sm font-medium text-foreground">
								{correction.replacement.renderedMinutes === null
									? "Minutes not rendered"
									: formatStudentMinutes(correction.replacement.renderedMinutes)}
							</dd>
							<dd class="mt-0.5 text-muted-foreground break-words">
								{correction.replacement.slug} · {correction.replacement.statusLabel}
							</dd>
							{#if correction.replacement.reviewReason}
								<dd class="mt-1 text-muted-foreground break-words">
									Adviser note: {correction.replacement.reviewReason}
								</dd>
							{/if}
						</div>
					</dl>
				</li>
			{/each}
		</ul>
	{/if}
</section>
