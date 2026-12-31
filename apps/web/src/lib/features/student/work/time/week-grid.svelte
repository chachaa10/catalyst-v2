<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import { cn } from "#lib/utils.js";

	import {
		formatMinutes,
		formatShortDay,
		formatWeekRange,
		statusLabel,
		statusTone,
		timeHref,
	} from "./helpers.ts";
	import type { TimeWorkspaceReadyData } from "./types.ts";

	interface Props {
		workspace: TimeWorkspaceReadyData;
	}

	let { workspace }: Props = $props();

	const selectedDate = $derived(workspace.selectedDate);

	const weekTitle = $derived(
		workspace.weekNumber === null
			? "Weekly time records"
			: `Week ${workspace.weekNumber} time records`
	);
</script>

<Card.Root class="min-w-0">
	<Card.Header>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<Card.Title class="text-lg">{weekTitle}</Card.Title>
				<Card.Description>
					{formatWeekRange(workspace.weekStart, workspace.weekEnd)} · {workspace.placement.companyName}
				</Card.Description>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<Button href={timeHref(workspace.prevWeek)} variant="outline" size="sm" class="min-h-11">
					<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
					Previous week
				</Button>
				<Button href="/student/time-records" variant="outline" size="sm" class="min-h-11">
					<HugeiconsIcon icon={Calendar03Icon} data-icon="inline-start" aria-hidden="true" />
					This week
				</Button>
				<Button href={timeHref(workspace.nextWeek)} variant="outline" size="sm" class="min-h-11">
					Next week
					<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
				</Button>
			</div>
		</div>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		<div class="rounded-xl border border-border">
			<Table.Root>
				<Table.Caption class="sr-only">
					Weekly time records for {formatWeekRange(workspace.weekStart, workspace.weekEnd)}
				</Table.Caption>
				<Table.Header>
					<Table.Row>
						<Table.Head class="ps-3">Day</Table.Head>
						<Table.Head>Time in</Table.Head>
						<Table.Head>Time out</Table.Head>
						<Table.Head class="text-right">Break</Table.Head>
						<Table.Head class="text-right">Rendered</Table.Head>
						<Table.Head class="pe-3">Status</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each workspace.days as day (day.date)}
						{@const selected = day.date === selectedDate}
						{@const record = day.records[0]}
						<Table.Row
							class={cn(selected ? "bg-state-info-soft hover:bg-state-info-soft" : "")}
						>
							<Table.Cell class="relative ps-3">
								{#if selected}
									<span
										aria-hidden="true"
										class="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-state-info-ink"
									></span>
								{/if}
								<a
									href={resolve(toAppPath(timeHref(workspace.weekStart, day.date)))}
									aria-current={selected ? "page" : undefined}
									class={cn(
										"flex min-h-11 flex-col justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
										selected ? "font-semibold text-foreground" : "hover:underline"
									)}
								>
									<span>{formatShortDay(day.date)}</span>
									{#if day.isToday}
										<span class="text-xs font-semibold text-state-info-ink">Today</span>
									{/if}
									{#if day.offSchedule}
										<span class="text-xs font-medium text-state-warning-ink">Off schedule</span>
									{/if}
								</a>
							</Table.Cell>
							<Table.Cell class="font-mono text-sm tabular-nums">
								{record === undefined ? "—" : record.timeIn}
							</Table.Cell>
							<Table.Cell class="font-mono text-sm tabular-nums">
								{record === undefined ? "—" : record.timeOut}
							</Table.Cell>
							<Table.Cell class="text-right font-mono text-sm tabular-nums">
								{record === undefined ? "—" : `${record.breakMinutes} min`}
							</Table.Cell>
							<Table.Cell class="text-right">
								{#if record === undefined}
									<span class={selected ? "text-foreground/80" : "text-muted-foreground"}>
										—
									</span>
								{:else}
									<span class="block font-mono text-sm tabular-nums">
										{record.renderedMinutes} min
									</span>
									<span
										class={cn(
											"block text-xs",
											selected ? "text-foreground/80" : "text-muted-foreground"
										)}
									>
										{formatMinutes(record.renderedMinutes)}
									</span>
									{#if record.excessMinutes > 0}
										<span class="block text-xs font-medium text-state-warning-ink">
											{record.excessMinutes} min withheld
										</span>
									{/if}
								{/if}
							</Table.Cell>
							<Table.Cell class="pe-3">
								{#if record === undefined}
									<span
										class={cn(
											"text-xs",
											selected ? "text-foreground/80" : "text-muted-foreground"
										)}
									>
										{day.isFuture ? "Future date" : "No record"}
									</span>
								{:else}
									<StatusBadge
										label={statusLabel(record.status)}
										tone={statusTone(record.status)}
									/>
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>

		<div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
			<p>
				<span class="text-muted-foreground">Week total:</span>
				<span class="font-mono font-medium tabular-nums">
					{workspace.weekTotalMinutes} min ({formatMinutes(workspace.weekTotalMinutes)})
				</span>
			</p>
			<p>
				<span class="text-muted-foreground">Approved:</span>
				<span class="font-mono font-medium tabular-nums">
					{workspace.weekApprovedMinutes} min
				</span>
			</p>
			<p>
				<span class="text-muted-foreground">Daily limit:</span>
				<span class="font-mono font-medium tabular-nums">
					{workspace.dailyLimitMinutes} min
				</span>
			</p>
		</div>
		<p class="text-xs text-muted-foreground">
			Totals count saved records in this week. Only approved records count toward official
			hours.
		</p>
	</Card.Content>
</Card.Root>
