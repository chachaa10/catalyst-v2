<script lang="ts">
	import BadgeCheckIcon from "@hugeicons/core-free-icons/BadgeCheckIcon";
	import BookmarkAdd01Icon from "@hugeicons/core-free-icons/BookmarkAdd01Icon";
	import BookmarkCheck02Icon from "@hugeicons/core-free-icons/BookmarkCheck02Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import CalendarCheck01Icon from "@hugeicons/core-free-icons/CalendarCheck01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import ArrowExpandDiagonal01Icon from "@hugeicons/core-free-icons/ArrowExpandDiagonal01Icon";
	import Minimize02Icon from "@hugeicons/core-free-icons/Minimize02Icon";
	import Money01Icon from "@hugeicons/core-free-icons/Money01Icon";
	import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
	import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";

	import EmployerMark from "./employer-mark.svelte";
	import type { Listing } from "./internships.js";

	let {
		job,
		saved,
		toggleSaved,
		actions,
		companyView,
		expanded,
		toggleExpand
	}: {
		job: Listing;
		saved: boolean;
		toggleSaved: (id: string) => void;
		actions: Snippet;
		companyView: boolean;
		expanded: boolean;
		toggleExpand: () => void;
	} = $props();

	let overviewOpen = $derived(companyView);

	const toggleOverview = () => {
		overviewOpen = !overviewOpen;
	};

	const save = () => {
		toggleSaved(job.id);
	};

	const allowance = $derived(job.allowance === 0 ? "Unpaid" : `₱${job.allowance} / day`);
</script>

<article class="min-h-0 rounded-xl border bg-card p-6 lg:h-full lg:overflow-y-auto">
	<div class="flex items-start gap-4">
		<EmployerMark company={job.company} large />

		<div class="min-w-0 flex-1">
			<Button
				variant="ghost"
				class="h-auto gap-2 p-0 text-left"
				aria-expanded={overviewOpen}
				onclick={toggleOverview}
			>
				<span class="text-base font-semibold">{job.company}</span>
				<HugeiconsIcon
					icon={BadgeCheckIcon}
					class="size-4 shrink-0 text-state-info-ink"
					aria-label="Verified company"
				/>
			</Button>
			<p class="mt-1 text-sm text-muted-foreground">{job.industry}</p>
		</div>

		<Button
			variant="ghost"
			size="icon"
			aria-label={expanded ? "Collapse details" : "Expand details"}
			aria-expanded={expanded}
			onclick={toggleExpand}
		>
			<HugeiconsIcon icon={expanded ? Minimize02Icon : ArrowExpandDiagonal01Icon} class="size-4" aria-hidden="true" />
		</Button>
	</div>

	{#if overviewOpen}
		<dl class="mt-4 grid gap-3 text-sm sm:grid-cols-3">
			<div>
				<dt class="text-xs text-muted-foreground">Industry</dt>
				<dd class="mt-1 font-medium">{job.industry}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">City</dt>
				<dd class="mt-1 font-medium">{job.location}</dd>
			</div>
			<div class="sm:col-span-3">
				<dt class="text-xs text-muted-foreground">Overview</dt>
				<dd class="mt-1 leading-6 text-muted-foreground">{job.description}</dd>
			</div>
		</dl>
	{/if}

	<h2 class="mt-5 text-2xl leading-tight font-semibold tracking-tight">{job.role}</h2>
	<p class="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
		<HugeiconsIcon icon={MapPinIcon} class="size-4 shrink-0" aria-hidden="true" />
		<span>{job.location} · {job.setup} · Posted {job.daysAgo} days ago</span>
	</p>

	<div class="sticky top-0 z-10 -mx-6 mt-3 flex flex-wrap items-center gap-3 bg-card px-6 py-2">
		{@render actions()}
		<Button variant="outline" class="h-10 shrink-0" onclick={save}>
			<HugeiconsIcon
				icon={saved ? BookmarkCheck02Icon : BookmarkAdd01Icon}
				class="size-4"
				data-icon="inline-start"
			/>
			{saved ? "Saved" : "Save"}
		</Button>
	</div>

	<Separator class="my-6" />

	<div class="grid grid-cols-2 gap-4">
		<div>
			<p class="flex items-center gap-2 text-xs text-muted-foreground">
				<HugeiconsIcon icon={Money01Icon} class="size-4 shrink-0" aria-hidden="true" />
				Daily allowance
			</p>
			<p class="mt-1 text-sm font-semibold">{allowance}</p>
		</div>
		<div>
			<p class="flex items-center gap-2 text-xs text-muted-foreground">
				<HugeiconsIcon icon={UserGroupIcon} class="size-4 shrink-0" aria-hidden="true" />
				Open positions
			</p>
			<p class="mt-1 text-sm font-semibold">{job.slots} slots</p>
		</div>
		<div>
			<p class="flex items-center gap-2 text-xs text-muted-foreground">
				<HugeiconsIcon icon={Calendar03Icon} class="size-4 shrink-0" aria-hidden="true" />
				Start date
			</p>
			<p class="mt-1 text-sm font-semibold">{job.start}</p>
		</div>
		<div>
			<p class="flex items-center gap-2 text-xs text-muted-foreground">
				<HugeiconsIcon icon={CalendarCheck01Icon} class="size-4 shrink-0" aria-hidden="true" />
				Apply by
			</p>
			<p class="mt-1 text-sm font-semibold">{job.deadline}</p>
		</div>
	</div>

	<Separator class="my-6" />

	<div class="space-y-6">
		<section>
			<h3 class="text-lg font-semibold">About the role</h3>
			<p class="mt-2 text-sm leading-6 text-foreground/80">{job.description}</p>
		</section>

		<section>
			<h3 class="text-lg font-semibold">What you'll do</h3>
			<ul class="mt-3 space-y-2">
				{#each job.responsibilities as responsibility (responsibility)}
					<li class="flex gap-3 text-sm leading-6 text-foreground/80">
						<span class="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true"></span>
						<span>{responsibility}</span>
					</li>
				{/each}
			</ul>
		</section>

		<section>
			<h3 class="text-lg font-semibold">Schedule</h3>
			<p class="mt-2 flex items-start gap-2 text-sm leading-6 text-muted-foreground">
				<HugeiconsIcon icon={Clock01Icon} class="mt-1 size-4 shrink-0" aria-hidden="true" />
				<span>{job.schedule}</span>
			</p>
		</section>

		<section>
			<h3 class="text-lg font-semibold">Qualifications</h3>
			<p class="mt-2 text-sm leading-6 text-muted-foreground">{job.qualification}</p>
		</section>

		<section>
			<h3 class="text-lg font-semibold">Skills</h3>
			<p class="mt-3 text-xs font-medium text-muted-foreground">Required</p>
			<div class="mt-2 flex flex-wrap gap-2">
				{#each job.skills.slice(0, 2) as skill (skill)}
					<Badge variant="secondary">{skill}</Badge>
				{/each}
			</div>
			<p class="mt-4 text-xs font-medium text-muted-foreground">Preferred</p>
			<div class="mt-2 flex flex-wrap gap-2">
				{#each job.skills.slice(2) as skill (skill)}
					<Badge variant="outline">{skill}</Badge>
				{/each}
			</div>
		</section>

		{#if job.recommended}
			<section>
				<h3 class="text-lg font-semibold">Why this matches</h3>
				<p class="mt-2 flex gap-2 text-sm leading-6 text-muted-foreground">
					<HugeiconsIcon icon={SparklesIcon} class="mt-1 size-4 shrink-0 text-state-info-ink" aria-hidden="true" />
					<span>{job.match}</span>
				</p>
			</section>
		{/if}

		<section>
			<h3 class="text-lg font-semibold">Application documents</h3>
			<div class="mt-3 space-y-3">
				<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
					<HugeiconsIcon icon={File02Icon} class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					<span class="text-sm font-medium">Resume</span>
					<span class="text-xs text-muted-foreground">Mika Reyes resume.pdf</span>
				</div>
				<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
					<HugeiconsIcon icon={File02Icon} class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					<span class="text-sm font-medium">Endorsement letter</span>
					<span class="text-xs text-muted-foreground">Attached for supervised practice</span>
				</div>
			</div>
		</section>
	</div>
</article>
