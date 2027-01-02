<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
	import FolderOpenIcon from "@hugeicons/core-free-icons/FolderOpenIcon";
	import Notebook01Icon from "@hugeicons/core-free-icons/Notebook01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import { Progress } from "#lib/components/ui/progress/index.js";
	import {
		formatStudentDate,
		formatStudentDateTime,
		formatStudentMinutes,
		studentMinutesProgress,
		studentStatusLabel,
	} from "#lib/features/student/format.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	const loaded = $derived(await data.deferred);

	const firstName = $derived(
		(data.account.name || data.account.email.split("@")[0] || "Student")
			.split(/\s+/u)
			.find((part) => part.length > 0) ?? "Student"
	);

	const placement = $derived(
		loaded.placement.kind === "ready" ? loaded.placement.value : null
	);

	const stageLabel = $derived.by(() => {
		if (placement === null) {
			return "Getting started";
		}

		if (placement.status === "active") {
			return "Active OJT";
		}

		if (placement.status === "completed") {
			return "Completed";
		}

		return "Placement ended";
	});

	const stageHint = $derived.by(() => {
		if (placement === null) {
			return "Two equal ways to start. Choose what fits your situation.";
		}

		if (placement.status === "active") {
			return "Your next work, hours and deadlines are in one place.";
		}

		if (placement.status === "completed") {
			return "Your official record is ready to review.";
		}

		return "Review the placement record and next steps.";
	});

	const progress = $derived(
		placement === null
			? null
			: studentMinutesProgress(
					placement.hours.recordedMinutes,
					placement.hours.targetMinutes
				)
	);

	const primaryAction = $derived.by(() => {
		if (placement === null) {
			return null;
		}

		if (placement.status === "active") {
			return { href: "/student/time-records", label: "Add time record" };
		}

		return { href: "/student/records", label: "View OJT records" };
	});

	const journeyStateFor = (status: string) => {
		if (status === "active") {
			return "current" as const;
		}

		if (status === "completed" || status === "ended") {
			return "done" as const;
		}

		return "upcoming" as const;
	};

	const journeySteps = $derived.by(() => {
		const status = placement?.status ?? "none";
		const done = status === "completed";

		return [
			{ label: "Placement confirmed", state: "done" as const },
			{
				label: "Active work",
				state: journeyStateFor(status),
			},
			{
				label: "Completion",
				state: done ? ("done" as const) : ("upcoming" as const),
			},
		];
	});

	const quickLinks = [
		{ href: "/student/placement", label: "My placement", icon: Briefcase01Icon },
		{ href: "/student/requirements", label: "Requirements", icon: FileCheckIcon },
		{ href: "/student/war", label: "Weekly reports", icon: File02Icon },
		{ href: "/student/time-records", label: "Time records", icon: Clock01Icon },
		{ href: "/student/journal", label: "Daily journal", icon: Notebook01Icon },
	];

	const activeApplicationsCount = $derived(loaded.activeApplications.length);
	const deadlines = $derived(loaded.deadlines);
</script>

<svelte:head>
	<title>Home · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<section>
		<p class="flex items-center gap-2 text-xs font-semibold tracking-wide text-state-info-ink uppercase">
			<span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
			{stageLabel}
		</p>
		<div class="mt-1">
			<PageHeader
				description={stageHint}
				title={`${loaded.greeting}, ${firstName}`}
			/>
		</div>
	</section>

	{#if loaded.placement.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your placement"
			description={loaded.placement.message}
			href="/student"
			actionLabel="Try again"
		/>
	{:else if placement === null}
		{#if loaded.pendingOffer}
			<Card class="border-primary/25">
				<CardContent class="flex flex-wrap items-center justify-between gap-4 py-5">
					<div class="min-w-0">
						<p class="text-xs font-semibold tracking-wide text-state-warning-ink uppercase">
							Offer waiting for your response
						</p>
						<p class="mt-1 text-lg font-semibold">{loaded.pendingOffer.companyName}</p>
						<p class="text-sm text-muted-foreground">{loaded.pendingOffer.postingTitle}</p>
						<p class="mt-1 text-sm">
							Respond by {formatStudentDateTime(loaded.pendingOffer.offerDeadline)}
						</p>
					</div>
					{#if loaded.offerHref}
						<Button href={loaded.offerHref}>
							Review offer
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="size-4"
								aria-hidden="true"
							/>
						</Button>
					{/if}
				</CardContent>
			</Card>
		{/if}

		<div class="grid gap-4 md:grid-cols-2">
			<Card>
				<CardHeader>
					<div class="flex items-start gap-3">
						<span
							aria-hidden="true"
							class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
						>
							<HugeiconsIcon icon={Compass01Icon} class="size-5" />
						</span>
						<div>
							<h2 class="text-lg font-semibold">Explore internships</h2>
							<p class="mt-0.5 text-sm text-muted-foreground">
								Browse verified companies, compare openings and apply to a role.
							</p>
						</div>
					</div>
				</CardHeader>
				<CardContent>
					<Button href="/student/postings" class="w-full sm:w-auto">
						Explore internships
					</Button>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<div class="flex items-start gap-3">
						<span
							aria-hidden="true"
							class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
						>
							<HugeiconsIcon icon={FolderOpenIcon} class="size-5" />
						</span>
						<div>
							<h2 class="text-lg font-semibold">Register an external internship</h2>
							<p class="mt-0.5 text-sm text-muted-foreground">
								Secured a company yourself? Submit it for company and adviser review.
							</p>
						</div>
					</div>
				</CardHeader>
				<CardContent>
					<Button href="/student/external/new" class="w-full sm:w-auto">
						Register external internship
					</Button>
				</CardContent>
			</Card>
		</div>

		{#if loaded.applications.kind === "error"}
			<FeedbackState
				kind="error"
				title="We could not load your applications"
				description={loaded.applications.message}
				href="/student"
				actionLabel="Try again"
			/>
		{:else if activeApplicationsCount > 0}
			<Card>
				<CardContent class="flex flex-wrap items-center justify-between gap-3 py-4">
					<div>
						<p class="font-medium">
							{activeApplicationsCount}
							{activeApplicationsCount === 1 ? "application" : "applications"} in progress
						</p>
						<p class="text-sm text-muted-foreground">
							Check interviews, offers and the next actor.
						</p>
					</div>
					<Button href="/student/applications" variant="outline">
						My applications
					</Button>
				</CardContent>
			</Card>
		{/if}

		<Card>
			<CardHeader>
				<h2 class="text-lg font-semibold">Before you apply</h2>
				<p class="text-sm text-muted-foreground">
					Complete these steps so an application is ready to send.
				</p>
			</CardHeader>
			<CardContent>
				<ul class="grid gap-2 sm:grid-cols-3">
					<li>
						<a
							href={resolve(toAppPath("/student/profile"))}
							class="flex h-full items-center justify-between gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						>
							Complete your profile
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
						</a>
					</li>
					<li>
						<a
							href={resolve(toAppPath("/student/documents"))}
							class="flex h-full items-center justify-between gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						>
							Upload your resume
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
						</a>
					</li>
					<li>
						<a
							href={resolve(toAppPath("/student/profile"))}
							class="flex h-full items-center justify-between gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						>
							Add your skills
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
						</a>
					</li>
				</ul>
			</CardContent>
		</Card>
	{:else}
		<Card>
			<CardHeader>
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="min-w-0">
						<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Current placement
						</p>
						<h2 class="mt-1 text-xl font-semibold">{placement.companyName}</h2>
						<p class="text-sm text-muted-foreground">
							{placement.programCode} · {placement.sectionCourseCode}
							{#if placement.route === "outside"}
								· External placement
							{/if}
						</p>
					</div>
					{#if primaryAction}
						<Button href={primaryAction.href}>
							{primaryAction.label}
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="size-4"
								aria-hidden="true"
							/>
						</Button>
					{/if}
				</div>
			</CardHeader>
			<CardContent class="flex flex-col gap-5">
				<dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Adviser
						</dt>
						<dd class="mt-1 text-sm font-medium">{placement.adviserName}</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Company supervisor
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{placement.supervisorName ?? "Not set"}
						</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Started
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{formatStudentDate(placement.startedAt)}
						</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Status
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{studentStatusLabel(placement.status)}
						</dd>
					</div>
				</dl>

				<div class="rounded-xl border border-border p-4">
					<div class="flex flex-wrap items-end justify-between gap-3">
						<div>
							<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Hours recorded
							</p>
							<p class="mt-1 font-mono text-2xl font-semibold">
								{formatStudentMinutes(placement.hours.recordedMinutes)}
							</p>
							{#if placement.hours.targetMinutes !== null}
								<p class="text-sm text-muted-foreground">
									of {formatStudentMinutes(placement.hours.targetMinutes)} target
								</p>
							{:else}
								<p class="text-sm text-muted-foreground">
									The hours target is not set yet.
								</p>
							{/if}
						</div>
						{#if progress}
							<div class="text-end">
								<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Remaining
								</p>
								<p class="mt-1 font-mono text-lg font-semibold">
									{formatStudentMinutes(progress.remaining)}
								</p>
								<p class="text-xs text-muted-foreground">{progress.percent}% recorded</p>
							</div>
						{/if}
					</div>
					{#if progress}
						<Progress value={progress.percent} max={100} class="mt-3" />
						<p class="sr-only">
							{progress.percent}% of the hours target is recorded.
						</p>
					{/if}
				</div>

				<nav aria-label="Journey progress">
					<ol class="grid gap-2 sm:grid-cols-3">
						{#each journeySteps as step, index (step.label)}
							<li
								class="flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-sm {step.state ===
								'done'
									? 'border-state-success-ink/30 bg-state-success-soft text-state-success-ink'
									: step.state === 'current'
										? 'border-primary/30 bg-primary/5 font-medium text-foreground'
										: 'border-border text-muted-foreground'}"
							>
								<span
									aria-hidden="true"
									class="grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold {step.state ===
									'done'
										? 'border-state-success-ink/40'
										: step.state === 'current'
											? 'border-primary text-primary'
											: 'border-border'}"
								>
									{index + 1}
								</span>
								<span class="min-w-0 wrap-anywhere">
									{step.label}
									<span class="sr-only">
										— {step.state === "done"
											? "completed"
											: step.state === "current"
												? "current stage"
												: "upcoming"}
									</span>
								</span>
							</li>
						{/each}
					</ol>
				</nav>

				<dl class="grid gap-4 sm:grid-cols-2">
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							<a class="underline underline-offset-4" href={resolve(toAppPath("/student/narrative"))}>Narrative report</a>
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{studentStatusLabel(placement.narrativeStatus)}
						</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Performance evaluation
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{#if placement.pefBlockedReason}
								{placement.pefBlockedReason}
							{:else if placement.pefOpen}
								Open
							{:else}
								Not available yet
							{/if}
						</dd>
					</div>
				</dl>
			</CardContent>
		</Card>

		<section>
			<h2 class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
				Your OJT
			</h2>
			<ul class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
				{#each quickLinks as link (link.href)}
					<li>
						<a
							href={resolve(toAppPath(link.href))}
							class="flex h-full items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						>
							<HugeiconsIcon
								icon={link.icon}
								class="size-4 shrink-0 text-primary"
								aria-hidden="true"
							/>
							{link.label}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if deadlines.length > 0}
		<section>
			<h2 class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
				Upcoming deadlines
			</h2>
			<ul class="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
				{#each deadlines as deadline (`${deadline.at}${deadline.title}${deadline.label}${deadline.href}`)}
					<li class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
						<div class="min-w-0">
							<p class="text-sm font-medium">{deadline.title}</p>
							<p class="text-xs text-muted-foreground">{deadline.label}</p>
						</div>
						<div class="flex items-center gap-3">
							<span class="font-mono text-sm">{formatStudentDateTime(deadline.at)}</span>
							<Button href={deadline.href} variant="outline" size="sm">
								Open
							</Button>
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div class="grid gap-6 lg:grid-cols-2">
		{#if loaded.announcements.kind === "error"}
			<FeedbackState
				kind="error"
				title="We could not load announcements"
				description={loaded.announcements.message}
				href="/student"
				actionLabel="Try again"
			/>
		{:else if loaded.announcements.kind === "ready" && loaded.announcements.value.length > 0}
			<section>
				<div class="flex items-center justify-between gap-2">
					<h2 class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
						Announcements
					</h2>
					<a
						href={resolve(toAppPath("/student/announcements"))}
						class="text-sm font-medium text-primary underline-offset-4 hover:underline"
					>
						View all
					</a>
				</div>
				<ul class="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
					{#each loaded.announcements.value as announcement (announcement.id)}
						<li class="px-4 py-3">
							<a
								href={resolve(toAppPath(`/student/announcements/${announcement.id}`))}
								class="font-medium underline-offset-4 hover:underline"
							>
								{announcement.title}
							</a>
							<p class="mt-0.5 text-xs text-muted-foreground">
								{announcement.adviserName} · {formatStudentDate(announcement.postedAt)}
							</p>
							<p class="mt-1 line-clamp-2 text-sm text-muted-foreground">
								{announcement.body}
							</p>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if loaded.activity.kind === "error"}
			<FeedbackState
				kind="error"
				title="We could not load your recent activity"
				description={loaded.activity.message}
				href="/student"
				actionLabel="Try again"
			/>
		{:else if loaded.activity.kind === "ready" && loaded.activity.value.length > 0}
			<section>
				<div class="flex items-center justify-between gap-2">
					<h2 class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
						Recent activity
					</h2>
					<a
						href={resolve(toAppPath("/student/notifications"))}
						class="text-sm font-medium text-primary underline-offset-4 hover:underline"
					>
						View all
					</a>
				</div>
				<ul class="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
					{#each loaded.activity.value as item (item.id)}
						<li class="px-4 py-3">
							<p class="text-sm font-medium">{item.subject}</p>
							{#if item.body}
								<p class="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
									{item.body}
								</p>
							{/if}
							<p class="mt-0.5 text-xs text-muted-foreground">
								{formatStudentDateTime(item.createdAt)}
							</p>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>
