<script lang="ts">
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Progress } from "#lib/components/ui/progress/index.js";
	import { formatStudentMinutes } from "#lib/features/student/format.ts";

	import type { CreditSummaryView } from "./types.ts";

	interface Props {
		placementSlug: string;
		view: CreditSummaryView;
	}

	let { placementSlug, view }: Props = $props();

	const encodedSlug = $derived(encodeURIComponent(placementSlug));

	const showProgress = $derived(
		view.targetMinutes !== null &&
			view.targetMinutes > 0 &&
			view.progressPercent !== null
	);

	const progressPercent = $derived(
		Math.min(100, Math.max(0, view.progressPercent ?? 0))
	);

	const targetHelper = $derived(
		view.targetMinutes === null
			? "The locked target is not set for this placement."
			: `Against the locked target of ${formatStudentMinutes(view.targetMinutes)}.`
	);

	const summaryCards = $derived([
		{
			fallback: "Not recorded",
			helper: "All non-voided rendered minutes",
			label: "Rendered",
			minutes: view.actualMinutes,
		},
		{
			fallback: "Not recorded",
			helper: "Regular approved plus authorized overtime",
			label: "Verified",
			minutes: view.verifiedMinutes,
		},
		{
			fallback: "Not recorded",
			helper: "Excess overtime waiting for adviser decision",
			label: "Pending",
			minutes: view.pendingOvertimeMinutes,
		},
		{
			fallback: "Not recorded",
			helper: "Held until mandatory initial requirements pass",
			label: "Credit withheld",
			minutes: view.creditWithheldMinutes,
		},
		{
			fallback: "Not recorded",
			helper: "Official credited minutes",
			label: "Credited",
			minutes: view.officialMinutes,
		},
		{
			fallback: "Not set",
			helper: targetHelper,
			label: "Remaining",
			minutes: view.remainingMinutes,
		},
	]);

	const breakdownRows = $derived([
		{
			fallback: "Not recorded",
			label: "Regular approved",
			minutes: view.regularMinutes,
		},
		{
			fallback: "Not recorded",
			label: "Approved overtime",
			minutes: view.approvedOvertimeMinutes,
		},
		{
			fallback: "Not recorded",
			label: "Authorized overtime",
			minutes: view.authorizedOvertimeMinutes,
		},
		{
			fallback: "Not recorded",
			label: "Denied overtime",
			minutes: view.deniedOvertimeMinutes,
		},
		{
			fallback: "Not recorded",
			label: "Carry-over",
			minutes: view.carryOverMinutes,
		},
		{
			fallback: "No ceiling",
			label: "Credit ceiling",
			minutes: view.creditCeilingMinutes,
		},
		{
			fallback: "Not recorded",
			label: "Excess above target",
			minutes: view.excessMinutes,
		},
	]);
</script>

<div class="flex flex-col gap-6">
	<section
		class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
		aria-labelledby="credit-placement-heading"
	>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<h2 id="credit-placement-heading" class="text-lg font-semibold break-words">
					{view.companyName}
				</h2>
				<p class="mt-0.5 text-sm break-words text-foreground">
					{view.positionTitle}
				</p>
				<p class="mt-0.5 text-xs break-words text-muted-foreground">
					{view.programName} ({view.programCode})
				</p>
			</div>
			<StatusBadge label={view.statusLabel} tone="neutral" />
		</div>

		{#if view.canRecord}
			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Recording is open</Alert.Title>
				<Alert.Description class="text-foreground/80">
					Recording is open for this placement.
				</Alert.Description>
			</Alert.Root>
		{:else if view.blockedReason}
			<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink">
				<HugeiconsIcon icon={TriangleAlertIcon} aria-hidden="true" />
				<Alert.Title>Work recording is blocked</Alert.Title>
				<Alert.Description class="break-words text-foreground/80">
					{view.blockedReason}
				</Alert.Description>
			</Alert.Root>
		{/if}

		<div class="flex flex-wrap gap-2">
			<Button
				href={`/student/records/${encodedSlug}/overtime`}
				variant="outline"
				class="min-h-11"
			>
				<HugeiconsIcon icon={Clock01Icon} class="size-4" aria-hidden="true" />
				Overtime letters
			</Button>
		</div>
	</section>

	<section
		class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
		aria-labelledby="credit-summary-heading"
	>
		<div>
			<h2 id="credit-summary-heading" class="text-lg font-semibold">
				Credit summary
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Minute totals for this placement against the locked target.
			</p>
		</div>

		<dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each summaryCards as card (card.label)}
				<div class="min-w-0 rounded-lg border border-border p-3">
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						{card.label}
					</dt>
					<dd
						class="mt-1 font-mono text-base font-semibold break-words"
						title={card.minutes === null ? "Not set" : `${card.minutes} minutes`}
					>
						{card.minutes === null ? card.fallback : formatStudentMinutes(card.minutes)}
					</dd>
					<dd class="mt-1 text-xs break-words text-muted-foreground">
						{card.helper}
					</dd>
				</div>
			{/each}
		</dl>

		{#if showProgress}
			<div class="flex flex-col gap-2 border-t border-border pt-4">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<p class="text-sm font-medium">Official credit progress</p>
					<p class="font-mono text-sm font-medium">
						{progressPercent}% of target
					</p>
				</div>
				<Progress
					value={progressPercent}
					max={100}
					aria-label="Official credit progress"
				/>
			</div>
		{/if}

		<div class="rounded-lg border border-border bg-muted/30 px-3 py-3">
			<p class="text-sm font-medium break-words">
				{#if view.pefThresholdMinutes === null}
					PEF threshold: Not set
				{:else}
					PEF threshold: {formatStudentMinutes(view.pefThresholdMinutes)} ·
					{view.pefUnlocked ? "Unlocked" : "Locked"}
				{/if}
			</p>
			{#if view.pefThresholdMinutes !== null}
				<p class="mt-1 text-xs break-words text-muted-foreground">
					Only official credit counts. Print the Performance Evaluation Form
					(PEF), ask your OJT Adviser to sign it and take it to your company
					for evaluation.
				</p>
				{#if view.pefUnlocked}
					<Button class="mt-3" variant="outline" href="/student/templates">
						View printable PEF
					</Button>
				{/if}
			{/if}
		</div>
	</section>

	<section
		class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
		aria-labelledby="credit-breakdown-heading"
	>
		<div>
			<h2 id="credit-breakdown-heading" class="text-lg font-semibold">
				How credit is calculated
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Each input to your official credited minutes.
			</p>
		</div>

		<dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each breakdownRows as row (row.label)}
				<div class="min-w-0">
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						{row.label}
					</dt>
					<dd
						class="mt-1 font-mono text-base font-semibold break-words"
						title={row.minutes === null ? undefined : `${row.minutes} minutes`}
					>
						{row.minutes === null ? row.fallback : formatStudentMinutes(row.minutes)}
					</dd>
				</div>
			{/each}
		</dl>
	</section>
</div>
