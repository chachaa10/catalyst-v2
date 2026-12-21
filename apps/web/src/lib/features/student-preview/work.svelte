<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Tabs from "#lib/components/ui/tabs/index.js";

	import { scenarios } from "./scenarios.js";
	import Attendance from "./attendance.svelte";

	let {
		screen,
		scenario,
		go,
		change
	}: {
		screen: string;
		scenario: string;
		go: (screen: string) => void;
		change: (scenario: string) => void;
	} = $props();

	type Facts = (typeof scenarios)[keyof typeof scenarios];

	type Status = "approved" | "pending" | "returned" | "locked" | "review";

	interface Item { label: string; status: Status; detail: string }

	const data: Record<string, Facts> = scenarios;

	const weeklyReports = [
		{ week: 1, date: "Jan 11, 2027" },
		{ week: 2, date: "Jan 18, 2027" },
		{ week: 3, date: "Jan 25, 2027" },
		{ week: 4, date: "Feb 1, 2027" },
		{ week: 5, date: "Feb 8, 2027" },
		{ week: 6, date: "Feb 15, 2027" },
		{ week: 7, date: "Feb 22, 2027" },
		{ week: 8, date: "Mar 1, 2027" },
		{ week: 9, date: "Mar 8, 2027" },
		{ week: 10, date: "Mar 15, 2027" },
		{ week: 11, date: "Mar 22, 2027" },
		{ week: 12, date: "Mar 29, 2027" }
	];

	const statusStyles: Record<Status, string> = {
		approved: "border-state-success-ink/30 bg-state-success-soft text-state-success-ink",
		pending: "border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink",
		returned: "border-state-danger-ink/30 bg-state-danger-soft text-state-danger-ink",
		locked: "border-state-neutral-ink/30 bg-state-neutral-soft text-state-neutral-ink",
		review: "border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink"
	};

	const statusLabels: Record<Status, string> = {
		approved: "Approved",
		pending: "In progress",
		returned: "Returned",
		locked: "Locked",
		review: "Under review"
	};

	let resubmitted = $state(false);

	const placed = $derived(!["new", "offer", "external"].includes(scenario));
	const facts = $derived(data[scenario] ?? scenarios.active);
	const approvedHours = $derived(facts.approvedMinutes / 60);
	const pendingHours = $derived(facts.pendingMinutes / 60);
	const targetHours = $derived(facts.targetMinutes / 60);
	const remainingHours = $derived(Math.max(targetHours - approvedHours, 0));
	const percent = $derived(Math.round((approvedHours / targetHours) * 100));
	const startLabel = $derived(facts.officialStart ? "Jan 11 2027" : "Not set");

	const signedWeeks = $derived(weeklyReports.slice(0, Math.min(12, Math.floor(approvedHours / 40))));

	const missingDetail = $derived.by(() => {
		if (scenario === "new") {
			return "Your profile and adviser are ready. No internship is selected yet.";
		}

		if (scenario === "offer") {
			return "Review the offer, then complete your initial folder before deployment.";
		}

		return "Your external internship is under adviser review. No placement is active yet.";
	});

	const placementStatus = $derived.by(() => {
		if (scenario === "cleared") {
			return {
				label: "Cleared",
				style: statusStyles.approved,
				guidance: "All requirements are approved. Attendance unlocks on the start date."
			};
		}

		if (scenario === "hold") {
			return {
				label: "On hold",
				style: statusStyles.pending,
				guidance: "Attendance is paused during the hold. Approved and pending hours are preserved."
			};
		}

		if (scenario === "returned") {
			return {
				label: resubmitted ? "Under review" : "Needs correction",
				style: resubmitted ? statusStyles.review : statusStyles.returned,
				guidance: "Add the missing guardian signature to the SCR before clearance."
			};
		}

		if (scenario === "completed") {
			return {
				label: "Completed",
				style: statusStyles.approved,
				guidance: "OJT is complete and the adviser decision is recorded."
			};
		}

		return {
			label: "Active",
			style: statusStyles.pending,
			guidance: "OJT is in progress. Attendance and the daily journal are open."
		};
	});

	const progressStatus = $derived.by<Status>(() => {
		if (scenario === "completed") {
			return "approved";
		}

		if (scenario === "cleared" || scenario === "returned") {
			return "locked";
		}

		return "pending";
	});

	const progressDetail = $derived.by(() => {
		if (scenario === "completed") {
			return "All entries verified";
		}

		if (scenario === "hold") {
			return "Paused during the hold";
		}

		if (scenario === "cleared" || scenario === "returned") {
			return "Unlocks on the start date";
		}

		return "Recorded during OJT";
	});

	const finalStatus: Status = $derived(scenario === "completed" ? "approved" : "locked");

	const finalDetail = $derived(
		scenario === "completed" ? "Approved by the adviser" : `Unlocks when the ${targetHours}-hour requirement is met`
	);

	const scrStatus = $derived.by<Status>(() => {
		if (scenario === "returned") {
			return resubmitted ? "review" : "returned";
		}

		return "approved";
	});

	const scrDetail = $derived(
		scenario === "returned" ? "Add the missing guardian signature to the SCR." : "Complete"
	);

	const initialItems = $derived<Item[]>([
		{ label: "Acceptance form", status: "approved", detail: "Signed and filed" },
		{ label: "Memorandum of agreement", status: "approved", detail: "Signed by all parties" },
		{
			label: "Statement of Co-Responsibility (SCR)",
			status: scrStatus,
			detail: scrDetail
		}
	]);

	const duringItems = $derived<Item[]>([
		{ label: "Time records", status: progressStatus, detail: progressDetail },
		{ label: "Apprentice Ledger", status: progressStatus, detail: progressDetail },
		{ label: "Weekly reports", status: progressStatus, detail: progressDetail }
	]);

	const finalItems = $derived<Item[]>([
		{ label: "Certificate of Completion", status: finalStatus, detail: finalDetail },
		{ label: "Performance Evaluation Form", status: finalStatus, detail: finalDetail },
		{ label: "Narrative Report", status: finalStatus, detail: finalDetail }
	]);

	let requirementTab = $derived<string>(scenario === "completed" ? "final" : "initial");
	let sampleAttached = $state(false);
</script>

<div class="flex w-full flex-col gap-5">
	{#if screen === "time" || screen === "journal" || screen === "war"}
		<Attendance {screen} {scenario} {go} {change} />
	{:else if !placed}
		<section class="rounded-xl border bg-card p-6" aria-label="No placement">
			<h2 class="text-xl font-semibold">No placement yet</h2>
			<p class="mt-1.5 text-sm text-muted-foreground">{missingDetail}</p>
			<div class="mt-4 flex flex-wrap gap-2">
				{#if scenario === "new"}
					<Button onclick={() => go("explore")}>Explore internships</Button>
					<Button variant="outline" onclick={() => go("external")}>Register external</Button>
				{:else if scenario === "offer"}
					<Button onclick={() => go("applications")}>Review offer</Button>
				{:else}
					<Button onclick={() => go("external")}>View registration</Button>
				{/if}
			</div>
			<p class="mt-4 border-t pt-4 text-xs text-muted-foreground">OJT screens unlock once a placement is cleared.</p>
		</section>
	{:else if screen === "placement"}
		<section class="rounded-xl border bg-card p-6" aria-label="Placement overview">
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="min-w-0">
					<h2 class="text-xl font-semibold">Northline Studio</h2>
					<p class="mt-1 text-sm text-muted-foreground">Web development intern</p>
				</div>
				<span class="inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium {placementStatus.style}">
					{placementStatus.label}
				</span>
			</div>

			<div class="mt-6 grid grid-cols-1 gap-4 border-t pt-6 sm:grid-cols-2">
				<div>
					<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Adviser</p>
					<p class="mt-1 text-sm">Ana Cruz</p>
				</div>
				<div>
					<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Start date</p>
					<p class="mt-1 font-mono text-sm">{startLabel}</p>
				</div>
			</div>

			<div class="mt-4 rounded-lg border bg-muted/30 p-4">
				<p class="text-sm">{placementStatus.guidance}</p>
			</div>

			<div class="mt-6 flex flex-wrap items-center gap-2 border-t pt-5">
				<Button variant="link" size="sm" class="px-0" onclick={() => go("requirements")}>
					Requirements
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
				{#if scenario === "cleared"}
					<Button onclick={() => change("active")}>Preview start date</Button>
				{/if}
			</div>
		</section>
	{:else if screen === "requirements"}
		<section class="rounded-xl border bg-card p-6" aria-label="Clearance requirements">
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h2 class="text-xl font-semibold">Clearance requirements</h2>
					<p class="mt-1 text-sm text-muted-foreground">Acceptance, MOA and SCR for Northline Studio</p>
				</div>
				<span class="inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium {placementStatus.style}">
					{placementStatus.label}
				</span>
			</div>

			<Tabs.Root bind:value={requirementTab} class="mt-6">
				<Tabs.List>
					<Tabs.Trigger value="initial">Initial</Tabs.Trigger>
					<Tabs.Trigger value="during">During OJT</Tabs.Trigger>
					<Tabs.Trigger value="final">Final</Tabs.Trigger>
				</Tabs.List>

				<Tabs.Content value="initial">
					<ul class="mt-4 divide-y">
						{#each initialItems as item (item.label)}
							<li class="flex flex-wrap items-start justify-between gap-3 py-3">
								<div class="min-w-0">
									<p class="text-sm font-medium">{item.label}</p>
									<p class="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>
								</div>
								<span class="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium {statusStyles[item.status]}">
									{statusLabels[item.status]}
								</span>
							</li>
						{/each}
					</ul>

					{#if scenario === "returned"}
						<div class="mt-4 rounded-lg border border-state-danger-ink/30 bg-state-danger-soft p-4">
							<p class="text-sm font-medium text-state-danger-ink">SCR {resubmitted ? "under review" : "needs correction"}</p>
							<p class="mt-1 text-sm text-state-danger-ink">Add the missing guardian signature to the SCR.</p>
							<div class="mt-3 flex flex-wrap gap-2">
								<Button
									size="sm"
									variant="outline"
									onclick={() => {
										sampleAttached = true;
										resubmitted = false;
									}}
								>
									Replace with sample PDF
								</Button>
								<Button size="sm" disabled={!sampleAttached} onclick={() => (resubmitted = true)}>Resubmit folder</Button>
							</div>
							{#if sampleAttached}
								<p class="mt-2 text-xs text-state-danger-ink">sample-scr.pdf is attached to the folder.</p>
							{/if}
							{#if resubmitted}
								<p class="mt-1 text-xs text-state-danger-ink">Resubmitted for adviser review.</p>
								<Button size="sm" class="mt-3" onclick={() => change("cleared")}>Preview clearance</Button>
							{/if}
						</div>
					{/if}
				</Tabs.Content>

				<Tabs.Content value="during">
					<ul class="mt-4 divide-y">
						{#each duringItems as item (item.label)}
							<li class="flex flex-wrap items-start justify-between gap-3 py-3">
								<div class="min-w-0">
									<p class="text-sm font-medium">{item.label}</p>
									<p class="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>
								</div>
								<span class="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium {statusStyles[item.status]}">
									{statusLabels[item.status]}
								</span>
							</li>
						{/each}
					</ul>
				</Tabs.Content>

				<Tabs.Content value="final">
					<ul class="mt-4 divide-y">
						{#each finalItems as item (item.label)}
							<li class="flex flex-wrap items-start justify-between gap-3 py-3">
								<div class="min-w-0">
									<p class="text-sm font-medium">{item.label}</p>
									<p class="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>
								</div>
								<span class="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium {statusStyles[item.status]}">
									{statusLabels[item.status]}
								</span>
							</li>
						{/each}
					</ul>
				</Tabs.Content>
			</Tabs.Root>

			<div class="mt-6 border-t pt-5">
				<Button variant="link" size="sm" class="px-0" onclick={() => go("placement")}>
					View placement
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
			</div>
		</section>
	{:else if screen === "records"}
		<section class="rounded-xl border bg-card p-6" aria-label="OJT hours">
			{#if scenario === "completed"}
				<h2 class="text-xl font-semibold">OJT completed · April 30, 2027</h2>
				<p class="mt-1 text-sm text-muted-foreground">Approved by Ana Cruz</p>
			{:else}
				<h2 class="text-xl font-semibold">Hours summary</h2>
			{/if}
			<div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
				<div class="rounded-lg border p-4">
					<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Approved</p>
					<p class="mt-1 font-mono text-2xl font-semibold tabular-nums">{approvedHours} h</p>
				</div>
				<div class="rounded-lg border p-4">
					<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Pending</p>
					<p class="mt-1 font-mono text-2xl font-semibold tabular-nums">{pendingHours} h</p>
				</div>
				<div class="rounded-lg border p-4">
					<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Remaining</p>
					<p class="mt-1 font-mono text-2xl font-semibold tabular-nums">{remainingHours} h</p>
				</div>
			</div>

			<div class="mt-5">
				<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
					<span>Progress toward {targetHours} hours</span>
					<span class="font-mono tabular-nums">{percent}%</span>
				</div>
				<div
					class="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
					role="progressbar"
					aria-label="Approved OJT hours"
					aria-valuemin="0"
					aria-valuemax="100"
					aria-valuenow={percent}
				>
					<div class="h-full rounded-full bg-primary" style="width: {percent}%"></div>
				</div>
			</div>

			<div class="mt-5 border-t pt-4">
				<Button variant="link" size="sm" class="px-0" onclick={() => go("requirements")}>
					View requirements
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
			</div>
		</section>

		<section class="rounded-xl border bg-card p-6" aria-label="Weekly report history">
			<h2 class="text-xl font-semibold">Signed weekly reports</h2>
			{#if signedWeeks.length}
				<ul class="mt-3 divide-y">
					{#each signedWeeks as report (report.week)}
						<li class="flex flex-wrap items-center justify-between gap-3 py-3">
							<span class="text-sm">Week {report.week}</span>
							<span class="inline-flex items-center rounded-full border border-state-success-ink/30 bg-state-success-soft px-2 py-0.5 text-xs font-medium text-state-success-ink">
								Signed · {report.date}
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-3 border-t pt-4 text-sm text-muted-foreground">No signed weekly reports yet.</p>
			{/if}
		</section>

		<section class="rounded-xl border bg-card p-6" aria-label="Prior placement">
			<h2 class="text-xl font-semibold">Prior placement</h2>
			<p class="mt-3 border-t pt-4 text-sm text-muted-foreground">No prior placement recorded.</p>
		</section>
	{/if}
</div>
