<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate, formatStudentMinutes } from "#lib/features/student/format.ts";

	import { formatFileSize, ojtWeeklyReportTone } from "./display.ts";
	import type { OjtWeekView } from "./types.ts";

	interface Props {
		weeks: OjtWeekView[];
	}

	let { weeks }: Props = $props();
</script>

<section
	class="rounded-xl border border-border bg-card"
	aria-labelledby="ojt-weekly-breakdown-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-2 px-4 py-4 sm:px-5">
		<div>
			<h2 id="ojt-weekly-breakdown-heading" class="text-lg font-semibold">
				Weekly breakdown
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Approved minutes count toward official hours. Pending and excluded
				minutes do not count.
			</p>
		</div>
		<span class="shrink-0 font-mono text-xs text-muted-foreground">
			{weeks.length} {weeks.length === 1 ? "week" : "weeks"}
		</span>
	</div>

	{#if weeks.length === 0}
		<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
			No time records have been recorded for this placement yet.
		</p>
	{:else}
		<ul class="divide-y divide-border border-t border-border">
			{#each weeks as week (week.weekStartDate)}
				<li class="flex flex-col gap-3 px-4 py-4 sm:px-5">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="min-w-0">
							<p class="text-sm font-medium text-foreground">
								Week {week.weekNumber}
							</p>
							<p class="mt-0.5 text-xs text-muted-foreground">
								{formatStudentDate(week.weekStartDate)} to
								{formatStudentDate(week.weekEndDate)}
							</p>
						</div>
						<StatusBadge
							label={`Weekly report: ${week.reportStatusLabel}`}
							tone={ojtWeeklyReportTone(week.reportStatusKey)}
						/>
					</div>

					<dl class="grid gap-3 text-xs sm:grid-cols-3">
						<div class="min-w-0">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Approved
							</dt>
							<dd class="mt-0.5 font-mono font-medium text-foreground">
								{formatStudentMinutes(week.approvedMinutes)}
								<span class="font-sans font-normal text-muted-foreground">
									({week.approvedCount} {week.approvedCount === 1 ? "record" : "records"})
								</span>
							</dd>
						</div>
						<div class="min-w-0">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Pending approval (not counted)
							</dt>
							<dd class="mt-0.5 font-mono font-medium text-foreground">
								{formatStudentMinutes(week.pendingMinutes)}
								<span class="font-sans font-normal text-muted-foreground">
									({week.pendingCount} {week.pendingCount === 1 ? "record" : "records"})
								</span>
							</dd>
						</div>
						<div class="min-w-0">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Excluded
							</dt>
							<dd class="mt-0.5 font-mono font-medium text-foreground">
								{formatStudentMinutes(week.excludedMinutes)}
								<span class="font-sans font-normal text-muted-foreground">
									({week.excludedCount} {week.excludedCount === 1 ? "record" : "records"})
								</span>
							</dd>
						</div>
					</dl>

					{#if week.reportFile}
						<p class="text-xs break-words text-muted-foreground">
							Signed weekly report:
							<a
								href={resolve(toAppPath(week.reportFile.href))}
								class="inline-flex min-h-11 items-center rounded-md text-sm font-medium break-words text-primary underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
							>
								{week.reportFile.fileName}
							</a>
							<span class="font-mono">
								({formatFileSize(week.reportFile.sizeBytes)})
							</span>
						</p>
					{/if}

					{#if week.reportFeedback}
						<p
							class="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-5 break-words text-muted-foreground"
						>
							Adviser feedback on the weekly report: {week.reportFeedback}
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
