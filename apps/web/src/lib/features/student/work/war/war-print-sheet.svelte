<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import PrinterIcon from "@hugeicons/core-free-icons/PrinterIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import {
		dayLabel,
		formatWeekRange,
		minuteLabel,
		timeStatusLabel,
		weekHref,
	} from "./helpers.ts";
	import type { StudentWarWeekReady } from "./types.ts";

	interface Props {
		week: StudentWarWeekReady;
	}

	let { week }: Props = $props();
</script>

<div class="flex flex-col gap-4">
	<div class="no-print flex flex-wrap items-center justify-between gap-2">
		<Button href={weekHref(week.weekStart)} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to week
		</Button>
		<Button type="button" class="min-h-11" onclick={() => window.print()}>
			<HugeiconsIcon icon={PrinterIcon} data-icon="inline-start" aria-hidden="true" />
			Print summary
		</Button>
	</div>

	<article
		class="sheet mx-auto w-full max-w-[816px] rounded-xl border border-border bg-card p-6 text-foreground"
	>
		<header class="flex flex-col gap-1 border-b border-border pb-4 text-center">
			<p class="text-base font-semibold tracking-tight">
				{week.placement.institutionName}
			</p>
			<h1 class="text-xl font-bold tracking-tight">Weekly Accomplishment Report</h1>
			<p class="text-sm text-muted-foreground">
				Week {week.weekNumber} · {formatWeekRange(week.weekStart, week.weekEnd)}
			</p>
		</header>

		<section class="mt-4">
			<h2 class="text-sm font-semibold">Student and placement details</h2>
			<dl class="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">School</dt>
					<dd class="min-w-0 break-words">{week.placement.institutionName}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Student</dt>
					<dd class="min-w-0 break-words">{week.placement.studentName}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Student ID</dt>
					<dd class="min-w-0 break-words">{week.placement.studentNumber || "Not set"}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Program</dt>
					<dd class="min-w-0 break-words">
						{week.placement.programName} ({week.placement.programCode})
					</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Section</dt>
					<dd class="min-w-0 break-words">{week.placement.sectionName || "Not set"}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Company</dt>
					<dd class="min-w-0 break-words">{week.placement.companyName}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Supervisor</dt>
					<dd class="min-w-0 break-words">{week.placement.supervisorName ?? "Not set"}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Adviser</dt>
					<dd class="min-w-0 break-words">{week.placement.adviserName ?? "Not set"}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Position</dt>
					<dd class="min-w-0 break-words">{week.placement.positionTitle}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Schedule</dt>
					<dd class="min-w-0 break-words">{week.placement.schedule ?? "Not set"}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-32 shrink-0 text-muted-foreground">Week</dt>
					<dd class="min-w-0 break-words">
						Week {week.weekNumber} · {formatWeekRange(week.weekStart, week.weekEnd)}
					</dd>
				</div>
			</dl>
		</section>

		<section class="mt-5">
			<h2 class="text-sm font-semibold">Daily attendance and accomplishments</h2>
			<div class="mt-2 rounded-lg border border-border">
				<Table.Root>
					<Table.Caption class="sr-only">
						Daily attendance and accomplishments for week {week.weekNumber}
					</Table.Caption>
					<Table.Header>
						<Table.Row>
							<Table.Head class="ps-3">Day</Table.Head>
							<Table.Head>Time in</Table.Head>
							<Table.Head>Time out</Table.Head>
							<Table.Head class="text-right">Break</Table.Head>
							<Table.Head class="text-right">Net</Table.Head>
							<Table.Head>Status</Table.Head>
							<Table.Head class="pe-3">Accomplishments</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each week.days as day (day.date)}
							<Table.Row class="align-top">
								<Table.Cell class="ps-3">
									<p class="font-medium">{dayLabel(day.date)}</p>
									<p class="text-xs text-muted-foreground">{formatStudentDate(day.date)}</p>
								</Table.Cell>
								<Table.Cell class="font-mono text-xs tabular-nums">
									{day.timeIn ?? "—"}
								</Table.Cell>
								<Table.Cell class="font-mono text-xs tabular-nums">
									{day.timeOut ?? "—"}
								</Table.Cell>
								<Table.Cell class="text-right font-mono text-xs tabular-nums">
									{day.worked ? `${day.breakMinutes} min` : "—"}
								</Table.Cell>
								<Table.Cell class="text-right font-mono text-xs tabular-nums">
									{day.worked ? `${day.netMinutes} min` : "—"}
								</Table.Cell>
								<Table.Cell class="text-xs">
									{#if day.worked}
										{day.statuses.map((status) => timeStatusLabel(status)).join(", ")}
									{:else}
										No attendance
									{/if}
								</Table.Cell>
								<Table.Cell class="pe-3 text-xs">
									{#if day.worked}
										<span class="whitespace-pre-wrap">
											{day.accomplishment.trim().length > 0
												? day.accomplishment
												: "No accomplishments recorded."}
										</span>
									{:else}
										No attendance recorded.
									{/if}
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
			<div class="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
				<p>
					<span class="text-muted-foreground">Total attendance:</span>
					<span class="font-mono font-semibold tabular-nums">{week.totalMinutes} min</span>
					({minuteLabel(week.totalMinutes)})
				</p>
				<p>
					<span class="text-muted-foreground">Approved time records:</span>
					<span class="font-mono font-semibold tabular-nums">{week.approvedMinutes} min</span>
					({minuteLabel(week.approvedMinutes)})
				</p>
			</div>
			<p class="mt-1 text-xs text-muted-foreground">
				Hours come from structured time records. Only an approved weekly report earns credit
				for the complete week.
			</p>
		</section>

		<section class="mt-6 border-t border-border pt-4">
			<h2 class="text-sm font-semibold">Signatures</h2>
			<p class="mt-1 text-xs text-muted-foreground">
				Print this summary, sign it, obtain your supervisor's signature, and upload the signed
				PDF with the accuracy acknowledgment.
			</p>
			<div class="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
				<div>
					<div class="h-10 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Student signature</p>
					<p class="text-xs text-muted-foreground">
						{week.placement.studentName} · {week.placement.studentNumber || "No student ID"}
					</p>
				</div>
				<div>
					<div class="h-10 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Supervisor signature</p>
					<p class="text-xs text-muted-foreground">
						{week.placement.supervisorName ?? "Supervisor name"}
					</p>
				</div>
				<div>
					<div class="h-10 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Student date signed</p>
				</div>
				<div>
					<div class="h-10 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Supervisor date signed</p>
				</div>
			</div>
		</section>

		<footer class="mt-6 border-t border-border pt-3">
			<p class="text-xs font-medium text-muted-foreground">
				Structured version hash (SHA-256)
			</p>
			<p class="mt-1 font-mono text-[11px] break-all select-all">
				{week.contentHash}
			</p>
			<input type="hidden" name="contentHash" value={week.contentHash} readonly />
			<p class="mt-1 text-[11px] text-muted-foreground">
				This hash identifies the exact report version: student, placement, week, time record
				ids and minutes, and daily accomplishments. Material edits change the hash and
				require a new print and signature.
			</p>
		</footer>
	</article>
</div>

<style>
	@media print {
		:global(html) {
			color-scheme: light !important;
		}

		:global(body) {
			background: Canvas !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		:global(aside),
		:global(header),
		:global(.no-print),
		.no-print {
			display: none !important;
		}

		.sheet header {
			display: flex !important;
		}

		:global(div.min-h-svh) {
			display: block !important;
			background: Canvas !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		:global(main#student-content) {
			max-width: none !important;
			padding: 0 !important;
		}

		.sheet {
			max-width: none !important;
			border: 0 !important;
			border-radius: 0 !important;
			background: Canvas !important;
			color: CanvasText !important;
			border-color: GrayText !important;
			padding: 0 !important;
		}

		.sheet :global(*) {
			background: transparent !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		.sheet :global([data-slot="table-container"]) {
			overflow: visible !important;
		}
	}
</style>
