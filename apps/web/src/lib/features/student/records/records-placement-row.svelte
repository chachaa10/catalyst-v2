<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate, formatStudentMinutes } from "#lib/features/student/format.ts";

	import { ojtPlacementTone } from "./display.ts";
	import type { OjtPlacementRecordRowView } from "./types.ts";

	interface Props {
		item: OjtPlacementRecordRowView;
	}

	let { item }: Props = $props();
</script>

<a
	href={resolve(toAppPath(item.href))}
	class="flex min-h-11 flex-col gap-4 px-4 py-4 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-start sm:justify-between sm:px-5"
>
	<div class="min-w-0 flex-1">
		<div class="flex flex-wrap items-center gap-2">
			<h3 class="text-base leading-6 font-semibold break-words text-foreground">
				{item.companyName}
			</h3>
			<StatusBadge label={item.statusLabel} tone={ojtPlacementTone(item.statusKey)} />
			{#if item.isCurrent}
				<StatusBadge
					label={item.isOngoing ? "Current" : "Latest"}
					tone={item.isOngoing ? "active" : "neutral"}
				/>
			{/if}
		</div>
		<p class="mt-0.5 text-sm break-words text-foreground">
			{item.positionTitle}
		</p>
		<p class="mt-1 text-xs break-words text-muted-foreground">
			{item.programName} ({item.programCode}){#if item.sectionName} · {item.sectionName}{/if} · {item.sourceLabel}
		</p>
		<p class="mt-1 text-xs break-words text-muted-foreground">
			Official dates: {formatStudentDate(item.officialStartDate)} to
			{formatStudentDate(item.officialCompletionDate)}
		</p>
		{#if item.completedAt}
			<p class="mt-0.5 text-xs text-muted-foreground">
				Completion recorded {formatStudentDate(item.completedAt)}
			</p>
		{:else if item.endedAt}
			<p class="mt-0.5 text-xs text-muted-foreground">
				Ended {formatStudentDate(item.endedAt)}
			</p>
		{/if}
		<dl class="mt-3 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
			<div class="min-w-0">
				<dt class="font-medium tracking-wide text-muted-foreground uppercase">
					Official hours
				</dt>
				<dd class="mt-0.5 font-mono font-medium text-foreground">
					{formatStudentMinutes(item.hours.officialMinutes)}
					{#if item.hours.targetMinutes !== null}
						of {formatStudentMinutes(item.hours.targetMinutes)}
					{:else}
						(target not set)
					{/if}
				</dd>
			</div>
			<div class="min-w-0">
				<dt class="font-medium tracking-wide text-muted-foreground uppercase">
					Authorized carry-over
				</dt>
				<dd class="mt-0.5 font-mono font-medium text-foreground">
					{formatStudentMinutes(item.hours.carryOverMinutes)}
				</dd>
			</div>
			<div class="min-w-0">
				<dt class="font-medium tracking-wide text-muted-foreground uppercase">
					Remaining
				</dt>
				<dd class="mt-0.5 font-mono font-medium text-foreground">
					{item.hours.remainingMinutes === null
						? "Not set"
						: formatStudentMinutes(item.hours.remainingMinutes)}
				</dd>
			</div>
			<div class="min-w-0">
				<dt class="font-medium tracking-wide text-muted-foreground uppercase">
					Approved excess
				</dt>
				<dd class="mt-0.5 font-mono font-medium text-foreground">
					{formatStudentMinutes(item.hours.excessMinutes)}
				</dd>
			</div>
			<div class="min-w-0">
				<dt class="font-medium tracking-wide text-muted-foreground uppercase">
					Pending approval (not counted)
				</dt>
				<dd class="mt-0.5 font-mono font-medium text-foreground">
					{formatStudentMinutes(item.hours.pendingMinutes)}
				</dd>
			</div>
			<div class="min-w-0">
				<dt class="font-medium tracking-wide text-muted-foreground uppercase">
					Completion
				</dt>
				<dd class="mt-0.5 text-sm font-medium break-words text-foreground">
					{item.completion.label}
				</dd>
			</div>
		</dl>
	</div>

	<div class="flex shrink-0 items-center gap-1.5 self-start text-sm font-medium text-primary sm:self-center">
		<span>Open records</span>
		<HugeiconsIcon
			icon={ArrowRight01Icon}
			class="size-4 shrink-0"
			aria-hidden="true"
		/>
	</div>
</a>
