<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Message02Icon from "@hugeicons/core-free-icons/Message02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import { cn } from "#lib/utils.js";

	import {
		formatWeekRange,
		minuteLabel,
		reportStatusLabel,
		reportStatusTone,
		timeRecordSummary,
		weekActionLabel,
		weekHref,
	} from "./helpers.ts";
	import type { StudentWarOverviewView } from "./types.ts";

	interface Props {
		overview: Extract<StudentWarOverviewView, { kind: "ready" }>;
	}

	let { overview }: Props = $props();

	const latestWeekStart = $derived(overview.weeks.at(-1)?.weekStart ?? "");
</script>

<div class="flex flex-col gap-4">
	<Card.Root>
		<Card.Header>
			<div class="min-w-0">
				<Card.Title class="text-lg">Authorized weeks</Card.Title>
				<Card.Description>
					Weeks run Sunday through Saturday from your official start. Time totals come from your time
					records, and credited minutes appear only after your adviser approves the week.
				</Card.Description>
			</div>
		</Card.Header>
		<Card.Content class="p-0">
			<div class="border-t border-border">
				<Table.Root>
					<Table.Caption class="sr-only">
						Weekly reports and time records by authorized week
					</Table.Caption>
					<Table.Header>
						<Table.Row>
							<Table.Head class="ps-4">Week</Table.Head>
							<Table.Head>Time records</Table.Head>
							<Table.Head>Report status</Table.Head>
							<Table.Head class="text-right">Credited minutes</Table.Head>
							<Table.Head>Feedback</Table.Head>
							<Table.Head class="pe-4 text-right">Action</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each overview.weeks as week (week.weekStart)}
							{@const actionLabel = weekActionLabel({
								hasTimeRecords: week.hasTimeRecords,
								reportStatus: week.report?.status ?? null,
							})}
							{@const isLatest = week.weekStart === latestWeekStart}
							<Table.Row
								class={cn(
									"align-top",
									isLatest ? "bg-state-info-soft hover:bg-state-info-soft" : ""
								)}
							>
								<Table.Cell class="relative ps-4">
									{#if isLatest}
										<span
											aria-hidden="true"
											class="absolute inset-y-2 start-0 w-[3px] rounded-full bg-state-info-ink"
										></span>
									{/if}
									<p class="font-semibold text-foreground">
										Week {week.weekNumber}
										{#if isLatest}
											<span class="ms-1 text-xs font-semibold text-state-info-ink">Current</span>
										{/if}
									</p>
									<p
										class={cn(
											"mt-0.5 text-xs",
											isLatest ? "text-foreground/80" : "text-muted-foreground"
										)}
									>
										{formatWeekRange(week.weekStart, week.weekEnd)}
									</p>
								</Table.Cell>
								<Table.Cell>
									<p class="text-sm text-foreground">
										{timeRecordSummary(
											week.statusCounts,
											week.totalMinutes,
											week.hasTimeRecords
										)}
									</p>
								</Table.Cell>
								<Table.Cell>
									<StatusBadge
										label={reportStatusLabel(week.report?.status ?? "none")}
										tone={reportStatusTone(week.report?.status ?? "none")}
									/>
								</Table.Cell>
								<Table.Cell class="text-right">
									{#if week.creditedMinutes !== null}
										<span class="font-mono text-sm tabular-nums text-foreground">
											{minuteLabel(week.creditedMinutes)}
										</span>
									{:else}
										<span
											class={cn(
												"text-xs",
												isLatest ? "text-foreground/80" : "text-muted-foreground"
											)}
										>
											Not credited
										</span>
									{/if}
								</Table.Cell>
								<Table.Cell>
									{#if week.feedbackPreview}
										<span class="flex items-start gap-1.5 text-xs text-state-warning-ink">
											<HugeiconsIcon
												icon={Message02Icon}
												class="mt-0.5 size-3.5 shrink-0"
												aria-hidden="true"
											/>
											<span class="line-clamp-2">{week.feedbackPreview}</span>
										</span>
									{:else}
										<span class={isLatest ? "text-foreground/80" : "text-muted-foreground"}>
											—
										</span>
									{/if}
								</Table.Cell>
								<Table.Cell class="pe-4 text-right">
									<Button
										href={weekHref(week.weekStart)}
										variant={isLatest ? "default" : "outline"}
										size="sm"
										class="min-h-11"
										aria-label={`${actionLabel} for week ${week.weekNumber}`}
									>
										{actionLabel}
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											data-icon="inline-end"
											aria-hidden="true"
										/>
									</Button>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
		</Card.Content>
	</Card.Root>
</div>
