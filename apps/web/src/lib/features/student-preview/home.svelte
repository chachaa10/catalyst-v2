<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import Building01Icon from "@hugeicons/core-free-icons/Building01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File01Icon from "@hugeicons/core-free-icons/File01Icon";
	import Note01Icon from "@hugeicons/core-free-icons/Note01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";

	import { scenarios } from "./scenarios.js";

	let {
		scenario,
		go
	}: {
		screen: string;
		scenario: string;
		go: (screen: string) => void;
		change: (scenario: string) => void;
	} = $props();

	type Facts = (typeof scenarios)[keyof typeof scenarios];

	const data: Record<string, Facts> = scenarios;

	const facts = $derived(data[scenario] ?? scenarios.active);
	const approvedHours = $derived((facts.approvedMinutes + facts.carryMinutes) / 60);
	const pendingHours = $derived(facts.pendingMinutes / 60);
	const targetHours = $derived(facts.targetMinutes / 60);
	const remainingHours = $derived(Math.max(targetHours - approvedHours, 0));
	const percent = $derived(Math.min(Math.round((approvedHours / targetHours) * 100), 100));

	const identity = $derived(
		facts.company && facts.role
			? `${facts.company} · ${facts.role}`
			: `${facts.program} · Section ${facts.section}`
	);

	const greeting = $derived(facts.student.split(" ")[0] ?? "Mika");

	const decisions = $derived<
		Record<string, { title: string; detail: string; action: string; target: string }>
	>({
		offer: {
			title: "Northline Studio sent you an offer",
			detail: "Check the terms and response deadline before deciding.",
			action: "Review offer",
			target: "applications"
		},
		external: {
			title: "Registration under review",
			detail: "Your adviser is reviewing the placement.",
			action: "View registration",
			target: "external"
		},
		returned: {
			title: "Requirements need attention",
			detail: facts.feedback ?? "Review your requirements and resubmit.",
			action: "Correct SCR",
			target: "requirements"
		},
		cleared: {
			title: "Placement cleared",
			detail: `${identity}. Attendance opens on the start date.`,
			action: "View placement",
			target: "placement"
		},
		completed: {
			title: "OJT complete",
			detail: "Your summary and approved documents are ready.",
			action: "View OJT records",
			target: "records"
		},
		hold: {
			title: "Placement on hold",
			detail: `${identity}. Your time records are safe while the placement is paused.`,
			action: "View hold details",
			target: "placement"
		}
	});

	const decision = $derived(decisions[scenario]);

	const decisionFacts = $derived.by(() => {
		const items: { label: string; value: string }[] = [];

		if (scenario === "offer") {
			items.push(
				{ label: "Company", value: facts.company ?? "Not set" },
				{ label: "Position", value: facts.role ?? "Not set" },
				{ label: "Adviser", value: facts.adviser }
			);
		} else if (scenario === "external") {
			items.push(
				{ label: "Company verification", value: "Complete" },
				{ label: "Adviser review", value: "Pending" },
				{ label: "Adviser", value: facts.adviser }
			);
		} else if (scenario === "returned") {
			items.push(
				{ label: "Acceptance", value: "Approved" },
				{ label: "MOA", value: "Approved" },
				{ label: "SCR", value: "Needs correction" }
			);
		} else if (scenario === "cleared") {
			items.push(
				{ label: "Official start", value: "January 11, 2027" },
				{ label: "Attendance", value: "Locked until start" },
				{ label: "Adviser", value: facts.adviser }
			);
		} else if (scenario === "completed") {
			items.push(
				{ label: "Approved", value: `${approvedHours} hours` },
				{ label: "Approved by", value: facts.adviser },
				{ label: "Completed", value: "April 30, 2027" }
			);
		} else if (scenario === "hold") {
			items.push(
				{ label: "Approved", value: `${approvedHours} hours` },
				{ label: "Pending", value: `${pendingHours} hours` },
				{ label: "Attendance", value: "Paused" }
			);
		}

		return items;
	});
</script>

<div class="flex w-full flex-col gap-5">
	<header class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h1 class="text-3xl font-semibold tracking-tight">Good morning, {greeting}</h1>
			<p class="mt-1 text-sm text-muted-foreground">{identity}</p>
			{#if scenario === "active"}
				<p class="mt-0.5 text-xs text-muted-foreground">Thursday, February 25, 2027</p>
			{:else if scenario === "cleared"}
				<p class="mt-0.5 text-xs text-muted-foreground">Wednesday, January 6, 2027</p>
			{/if}
		</div>
		{#if scenario === "active"}
			<Button onclick={() => go("time")}>
				Add time record
				<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
			</Button>
		{/if}
	</header>

	{#if scenario === "active"}
		<section class="rounded-xl border bg-card p-6" aria-labelledby="ojt-progress-title">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="flex items-center gap-2.5">
					<h2 id="ojt-progress-title" class="text-xl font-semibold">OJT progress</h2>
					<span
						class="inline-flex items-center gap-1.5 rounded-full border border-state-success-ink/30 bg-state-success-soft px-2 py-0.5 text-xs font-medium text-state-success-ink"
					>
						<span class="size-1.5 rounded-full bg-state-success-ink"></span>
						Active
					</span>
				</div>
				<Button variant="ghost" size="sm" onclick={() => go("records")}>
					View records
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
			</div>

			<div class="mt-5 flex flex-wrap items-end justify-between gap-2">
				<p class="font-mono text-4xl font-semibold leading-none tabular-nums">
					{approvedHours}
					<span class="text-2xl font-normal text-muted-foreground">/ {targetHours} hours</span>
				</p>
				<p class="font-mono text-2xl font-medium leading-none tabular-nums text-muted-foreground">
					{percent}%
				</p>
			</div>

			<div
				class="mt-4 h-[9px] w-full overflow-hidden rounded-full bg-muted"
				role="progressbar"
				aria-label="OJT progress"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={percent}
			>
				<div class="h-full rounded-full bg-primary" style="width: {percent}%"></div>
			</div>

			<div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
				<span class="inline-flex items-center gap-1.5">
					<span class="size-2 rounded-full bg-state-success-ink"></span>
					Approved {approvedHours} h
				</span>
				<span class="inline-flex items-center gap-1.5">
					<span class="size-2 rounded-full bg-state-warning-ink"></span>
					Pending review {pendingHours} h
				</span>
				<span class="inline-flex items-center gap-1.5">
					<span class="size-2 rounded-full bg-foreground/20"></span>
					Remaining {remainingHours} h
				</span>
			</div>
		</section>

		<div class="grid grid-cols-1 gap-5 lg:grid-cols-[1.65fr_1fr]">
			<section class="rounded-xl border bg-card p-6" aria-labelledby="todays-work-title">
				<h2 id="todays-work-title" class="text-xl font-semibold">Today's work</h2>
				<div class="mt-3 divide-y">
					<Button
						variant="ghost"
						class="h-auto w-full justify-start gap-3 rounded-lg px-1 py-3 text-left"
						onclick={() => go("time")}
					>
						<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
							<HugeiconsIcon icon={Clock01Icon} class="size-[18px]" aria-hidden="true" />
						</span>
						<span class="min-w-0 flex-1">
							<span class="block text-sm font-medium">Time record</span>
							<span class="block text-xs text-muted-foreground">No entry yet</span>
						</span>
						<HugeiconsIcon icon={ArrowRight01Icon} class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</Button>
					<Button
						variant="ghost"
						class="h-auto w-full justify-start gap-3 rounded-lg px-1 py-3 text-left"
						onclick={() => go("journal")}
					>
						<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
							<HugeiconsIcon icon={Note01Icon} class="size-[18px]" aria-hidden="true" />
						</span>
						<span class="min-w-0 flex-1">
							<span class="block text-sm font-medium">Daily journal</span>
							<span class="block text-xs text-muted-foreground">Private notes</span>
						</span>
						<HugeiconsIcon icon={ArrowRight01Icon} class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</Button>
					<Button
						variant="ghost"
						class="h-auto w-full justify-start gap-3 rounded-lg px-1 py-3 text-left"
						onclick={() => go("war")}
					>
						<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
							<HugeiconsIcon icon={File01Icon} class="size-[18px]" aria-hidden="true" />
						</span>
						<span class="min-w-0 flex-1">
							<span class="block text-sm font-medium">Weekly report</span>
							<span class="block text-xs text-muted-foreground">Week 7 · Draft</span>
						</span>
						<HugeiconsIcon icon={ArrowRight01Icon} class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</Button>
				</div>
			</section>

			<section class="rounded-xl border bg-card p-6" aria-labelledby="upcoming-title">
				<h2 id="upcoming-title" class="text-xl font-semibold">Upcoming</h2>
				<div class="mt-3 divide-y">
					<div class="flex items-start gap-4 py-3">
						<span class="w-14 shrink-0 font-mono text-xs font-medium uppercase tracking-wide text-muted-foreground">
							Feb 26
						</span>
						<div class="min-w-0">
							<p class="text-sm font-medium">Weekly report</p>
							<p class="text-xs text-muted-foreground">Week 7</p>
						</div>
					</div>
					<div class="flex items-start gap-4 py-3">
						<span class="w-14 shrink-0 font-mono text-xs font-medium uppercase tracking-wide text-muted-foreground">
							Feb 28
						</span>
						<div class="min-w-0">
							<p class="text-sm font-medium">Apprentice Ledger</p>
						</div>
					</div>
				</div>
			</section>
		</div>

		<section class="rounded-xl border bg-card p-6" aria-labelledby="announcements-title">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 id="announcements-title" class="text-xl font-semibold">Announcements</h2>
				<Button variant="link" size="sm" onclick={() => go("announcements")}>
					View all
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
			</div>
			<ul class="mt-2 divide-y text-sm">
				<li class="py-2.5">Week 7 submission reminder</li>
				<li class="py-2.5">School forms update</li>
			</ul>
		</section>
	{:else if scenario === "new"}
		<section aria-labelledby="choose-path-title">
			<h2 id="choose-path-title" class="text-xl font-semibold">Choose your path</h2>
			<div class="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
				<section class="rounded-xl border bg-card p-6" aria-labelledby="find-internship-title">
					<span class="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
						<HugeiconsIcon icon={Briefcase01Icon} class="size-5" aria-hidden="true" />
					</span>
					<h3 id="find-internship-title" class="mt-4 text-base font-semibold">Find an internship</h3>
					<p class="mt-1.5 text-sm text-muted-foreground">
						Browse onsite roles that match your skills and program.
					</p>
					<Button class="mt-5" onclick={() => go("explore")}>
						Explore internships
						<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
					</Button>
				</section>
				<section class="rounded-xl border bg-card p-6" aria-labelledby="external-internship-title">
					<span class="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
						<HugeiconsIcon icon={Building01Icon} class="size-5" aria-hidden="true" />
					</span>
					<h3 id="external-internship-title" class="mt-4 text-base font-semibold">Already have a company?</h3>
					<p class="mt-1.5 text-sm text-muted-foreground">
						Send your company details and acceptance letter for review.
					</p>
					<Button class="mt-5" onclick={() => go("external")}>
						Register external internship
						<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
					</Button>
				</section>
			</div>
		</section>

		<section class="rounded-xl border bg-card p-6" aria-labelledby="ready-to-apply-title">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 id="ready-to-apply-title" class="text-xl font-semibold">Get ready to apply</h2>
				<p class="text-sm text-muted-foreground">3 of 5 ready</p>
			</div>
			<div
				class="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted"
				role="progressbar"
				aria-label="Profile readiness"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow="60"
			>
				<div class="h-full rounded-full bg-primary" style="width: 60%"></div>
			</div>
			<ul class="mt-4 divide-y text-sm">
				<li class="flex flex-wrap items-center justify-between gap-2 py-2.5">
					<span class="inline-flex items-center gap-2">
						<span class="size-2 rounded-full bg-state-success-ink"></span>
						School details
					</span>
					<span class="text-xs text-muted-foreground">Completed</span>
				</li>
				<li class="flex flex-wrap items-center justify-between gap-2 py-2.5">
					<span class="inline-flex items-center gap-2">
						<span class="size-2 rounded-full bg-state-success-ink"></span>
						Contact information
					</span>
					<span class="text-xs text-muted-foreground">Completed</span>
				</li>
				<li class="flex flex-wrap items-center justify-between gap-2 py-2.5">
					<span class="inline-flex items-center gap-2">
						<span class="size-2 rounded-full bg-state-success-ink"></span>
						Skills
					</span>
					<span class="text-xs text-muted-foreground">Completed</span>
				</li>
				<li class="flex flex-wrap items-center justify-between gap-2 py-2.5">
					<span class="inline-flex items-center gap-2">
						<span class="size-2 rounded-full bg-state-warning-ink"></span>
						Résumé
					</span>
					<span class="text-xs text-muted-foreground">Pending</span>
				</li>
				<li class="flex flex-wrap items-center justify-between gap-2 py-2.5">
					<span class="inline-flex items-center gap-2">
						<span class="size-2 rounded-full bg-state-warning-ink"></span>
						Endorsement letter
					</span>
					<span class="text-xs text-muted-foreground">Pending</span>
				</li>
			</ul>
			<div class="mt-4 border-t pt-4">
				<Button variant="link" size="sm" onclick={() => go("profile")}>
					Review profile
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
			</div>
		</section>
	{:else if decision}
		<section class="rounded-xl border bg-card p-6" aria-labelledby="next-decision-title">
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="max-w-2xl">
					<h2 id="next-decision-title" class="text-xl font-semibold">{decision.title}</h2>
					<p class="mt-1.5 text-sm text-muted-foreground">{decision.detail}</p>
				</div>
				<Button onclick={() => go(decision.target)}>
					{decision.action}
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
			</div>

			<dl class="mt-5 grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-3">
				{#each decisionFacts as item (item.label)}
					<div>
						<dt class="text-xs text-muted-foreground">{item.label}</dt>
						<dd class="mt-1 text-sm font-semibold">{item.value}</dd>
					</div>
				{/each}
			</dl>
		</section>
	{/if}
</div>
