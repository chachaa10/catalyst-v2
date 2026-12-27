<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
  import { allowanceCategoryLabels } from "@catalyst-v2/core/internships-client";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import BadgeCheckIcon from "@hugeicons/core-free-icons/BadgeCheckIcon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import CalendarCheck01Icon from "@hugeicons/core-free-icons/CalendarCheck01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import Money01Icon from "@hugeicons/core-free-icons/Money01Icon";
	import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { page } from "$app/state";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { cn } from "#lib/utils.js";

	import type { DiscoveredPostingView } from "#lib/features/student/recruitment/shared/application-copy.ts";

	import BookmarkButton from "./bookmark-button.svelte";
	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { allowanceSummary } from "#lib/features/student/recruitment/shared/format.ts";
	import { scheduleCategoryLabels } from "./view.ts";

	interface Props {
		backHref?: string | null;
		bookmarkAction: string;
		bookmarkMode?: "detail" | "toggle";
		companyHref: string;
		mode?: "full" | "split";
		openFullHref?: string | null;
		posting: DiscoveredPostingView;
		returnTo?: string | null;
	}

	let {
		backHref = null,
		bookmarkAction,
		bookmarkMode = "detail",
		companyHref,
		mode = "full",
		openFullHref = null,
		posting,
		returnTo = null
	}: Props = $props();

	const allowance = $derived(
		allowanceSummary(posting.allowanceCentavos, posting.allowanceContext)
	);

	const payLabel = $derived.by(() => {
    if (posting.allowanceCategory) {return allowanceCategoryLabels[posting.allowanceCategory];}

		if (posting.allowanceCentavos === null) {
			return "Not stated";
		}

		if (posting.allowanceCentavos === 0) {
			return "Unpaid";
		}

		if (allowance.period === "Pay period not stated") {
			return `${allowance.label} · period not stated`;
		}

		return `${allowance.label} ${allowance.period}`;
	});

	const programLabel = $derived.by(() => {
		if (posting.eligibleAllPrograms) {
			return "All programs";
		}

		if (posting.programs.length > 0) {
			return posting.programs.map((program) => program.abbreviation).join(", ");
		}

		return "Not stated";
	});

	const applyHref = $derived(`/student/postings/${posting.slug}/apply`);

	const requirementsHref = $derived(
		`${page.url.pathname}${page.url.search}#application-requirements`
	);

	const actionBarClass = $derived(
		cn(
			"sticky z-10 -mx-6 flex flex-wrap items-center gap-2 border-y border-border bg-card/95 px-6 py-2 backdrop-blur",
			mode === "full" ? "top-16" : "top-0"
		)
	);
</script>

<article class="min-w-0 rounded-xl bg-card text-card-foreground">
	<div class="p-6">
		{#if mode === "full" && backHref}
			<Button href={backHref} variant="ghost" size="sm" class="mb-3 -ml-2">
				<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
				Back to results
			</Button>
		{/if}

		<div class="flex items-start gap-4">
			<EmployerMark large name={posting.company.name} />
			<div class="min-w-0 flex-1">
				<a
					href={resolve(toAppPath(companyHref))}
					class="inline-flex max-w-full items-center gap-2 rounded-md text-base font-semibold text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
				>
					<span class="truncate">{posting.company.name}</span>
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4 shrink-0" aria-hidden="true" />
				</a>
				<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
					<span class="inline-flex items-center gap-1 font-medium text-state-info-ink">
						<HugeiconsIcon icon={BadgeCheckIcon} class="size-3.5" aria-hidden="true" />
						Verified company
					</span>
					<span aria-hidden="true">·</span>
					<span>{posting.company.industry}</span>
				</p>
			</div>
		</div>

		<h2 class="mt-5 text-2xl leading-tight font-semibold tracking-tight text-foreground">
			{posting.title}
		</h2>
		<p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
			<HugeiconsIcon icon={MapPinIcon} class="size-4 shrink-0" aria-hidden="true" />
			<span>{posting.branches?.length ? posting.branches.filter((branch) => branch.accepting !== false).map((branch) => branch.address).join(", ") : posting.location}</span>
			<span aria-hidden="true">·</span>
			<span>Onsite</span>
			{#if posting.department}<span aria-hidden="true">·</span><span>{posting.department}</span>{/if}
		</p>

    {#if posting.branches?.length}
      <section class="my-4 grid gap-1" aria-labelledby="onsite-workplaces">
        <h3 id="onsite-workplaces" class="text-sm font-medium">Onsite workplaces</h3>
        <ul class="list-disc pl-5 text-sm">
          {#each posting.branches as branch (branch.id)}
            <li>
              {branch.address} · Target {branch.target} · {branch.accepting === false ? "Closed" : "Accepting applications"}
              {#if branch.accepting !== false && branch.cutoff}
                through {formatStudentDate(branch.cutoff.slice(0, 10))} Philippine time
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <div class={actionBarClass}>
			{#if posting.eligibility.eligible}
				<Button href={applyHref} class="min-h-9">Apply</Button>
			{:else}
				<Button href={requirementsHref} variant="outline" class="min-h-9">
					Why I cannot apply
				</Button>
			{/if}
			<BookmarkButton
				action={bookmarkAction}
				mode={bookmarkMode}
				postingId={posting.slug}
				saved={posting.saved}
				{returnTo}
			/>
			{#if openFullHref}
				<Button href={openFullHref} variant="outline" class="min-h-9">
					Open full page
				</Button>
			{/if}
		</div>

		<dl class="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={Money01Icon} class="size-4 shrink-0" aria-hidden="true" />
					Allowance
				</dt>
				<dd class="mt-1 text-sm font-semibold text-foreground">{payLabel}</dd>
			</div>
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={UserGroupIcon} class="size-4 shrink-0" aria-hidden="true" />
					Accepting locations
				</dt>
				<dd class="mt-1 text-sm font-semibold text-foreground">
					{posting.remainingSlots || 1}
				</dd>
			</div>
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={CalendarCheck01Icon} class="size-4 shrink-0" aria-hidden="true" />
					{posting.branches?.some((branch) => branch.accepting && branch.cutoff !== posting.cutoff) ? "First location closes on" : "Apply by"}
				</dt>
				<dd class="mt-1 text-sm font-semibold text-foreground">
					{formatStudentDate(posting.deadline)} Philippine time
          {#if posting.postedDeadline && posting.postedDeadline !== posting.deadline}
            <span class="block text-xs font-normal text-muted-foreground">Posted deadline {formatStudentDate(posting.postedDeadline)}</span>
          {/if}
				</dd>
			</div>
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={Calendar03Icon} class="size-4 shrink-0" aria-hidden="true" />
					Expected start
				</dt>
				<dd class="mt-1 text-sm font-semibold text-foreground">
					{formatStudentDate(posting.expectedStartDate)}
				</dd>
			</div>
      {#if posting.schedule}
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={Clock01Icon} class="size-4 shrink-0" aria-hidden="true" />
					Schedule
				</dt>
				<dd class="mt-1 text-sm font-semibold text-foreground">
					{posting.schedule ?? "Not stated"}
				</dd>
				{#if posting.schedule}
					<dd class="text-xs text-muted-foreground">
						{scheduleCategoryLabels[posting.scheduleCategory]}
					</dd>
				{/if}
			</div>
      {/if}
			<div>
				<dt class="text-xs text-muted-foreground">Program</dt>
				<dd class="mt-1 text-sm font-semibold text-foreground">{programLabel}</dd>
			</div>
		</dl>

		{#if posting.matching.reasons.length > 0}
			<Separator class="my-6" />
			<section aria-labelledby="match-heading">
				<h3 id="match-heading" class="text-base font-semibold text-foreground">
					Why this matches
				</h3>
				<ul class="mt-2 flex flex-col gap-1.5">
					{#each posting.matching.reasons as reason (reason)}
						<li class="flex items-start gap-2 text-sm leading-6 text-foreground/80">
							<HugeiconsIcon
								icon={SparklesIcon}
								class="mt-1 size-4 shrink-0 text-state-info-ink"
								aria-hidden="true"
							/>
							<span>{reason}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<Separator class="my-6" />

		<section id="application-requirements" aria-labelledby="requirements-heading">
			<h3 id="requirements-heading" class="text-base font-semibold text-foreground">
				Application requirements
			</h3>
			{#if posting.eligibility.eligible}
				<Alert.Root class="mt-3 border-state-success-ink/30 bg-state-success-soft">
					<HugeiconsIcon icon={Tick02Icon} aria-hidden="true" />
					<Alert.Title>You meet the current application requirements</Alert.Title>
					<Alert.Description>
						The school rechecks enrollment, program, year level, placement status and documents when you submit.
					</Alert.Description>
				</Alert.Root>
			{:else}
				<Alert.Root variant="destructive" class="mt-3">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>You cannot apply yet</Alert.Title>
					<Alert.Description>
						Resolve the items below before applying. The school rechecks eligibility when you submit.
					</Alert.Description>
				</Alert.Root>
				<ul class="mt-3 flex flex-col gap-2">
					{#each posting.eligibility.problems as problem (problem.code)}
						<li class="rounded-xl border border-border bg-background p-3">
							<p class="text-sm font-medium text-foreground">{problem.message}</p>
							<p class="mt-1 text-sm leading-5 text-muted-foreground">
								{problem.nextStep}
							</p>
							{#if problem.actionHref && problem.actionLabel}
								<Button
									href={problem.actionHref}
									variant="outline"
									size="sm"
									class="mt-2"
								>
									{problem.actionLabel}
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<Separator class="my-6" />

		<div class="flex flex-col gap-6">
			<section>
				<h3 class="text-base font-semibold text-foreground">About the role</h3>
				<p class="mt-2 text-sm leading-6 whitespace-pre-line text-foreground/80">
					{posting.description}
				</p>
			</section>

			<section>
				<h3 class="text-base font-semibold text-foreground">Responsibilities</h3>
				<p class="mt-2 text-sm leading-6 whitespace-pre-line text-muted-foreground">
					{posting.responsibilities ?? "Not stated."}
				</p>
			</section>

			<section>
				<h3 class="text-base font-semibold text-foreground">Qualifications</h3>
				<p class="mt-2 text-sm leading-6 whitespace-pre-line text-muted-foreground">
					{posting.qualifications ?? "Not stated."}
				</p>
			</section>

			<section>
				<h3 class="text-base font-semibold text-foreground">Skills</h3>
				<div class="mt-3 grid gap-4 sm:grid-cols-2">
					<div>
						<p class="text-xs font-medium text-muted-foreground">Required</p>
						<div class="mt-2 flex flex-wrap gap-2">
							{#each posting.requiredSkills as skill (skill.slug)}
								<Badge variant="secondary">{skill.name}</Badge>
							{:else}
								<p class="text-sm text-muted-foreground">None stated.</p>
							{/each}
						</div>
					</div>
					<div>
						<p class="text-xs font-medium text-muted-foreground">Preferred</p>
						<div class="mt-2 flex flex-wrap gap-2">
							{#each posting.preferredSkills as skill (skill.slug)}
								<Badge variant="outline">{skill.name}</Badge>
							{:else}
								<p class="text-sm text-muted-foreground">None stated.</p>
							{/each}
						</div>
					</div>
				</div>
			</section>

			<section class="rounded-xl border border-border bg-background p-4">
				<h3 class="text-base font-semibold text-foreground">Company</h3>
				<p class="mt-2 text-sm leading-6 text-muted-foreground">
					{posting.company.description ?? "No company overview is available yet."}
				</p>
				<dl class="mt-3 grid gap-2 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-xs text-muted-foreground">Industry</dt>
						<dd class="font-medium text-foreground">{posting.company.industry}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Business location</dt>
						<dd class="font-medium text-foreground">{posting.company.address}</dd>
					</div>
				</dl>
				<Button href={companyHref} variant="outline" size="sm" class="mt-3">
					View company profile
					<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
				</Button>
			</section>

			<section>
				<h3 class="text-base font-semibold text-foreground">Documents needed</h3>
				<ul class="mt-3 flex flex-col gap-3">
					{#each [posting.documents.resume, posting.documents.endorsement] as document (document.label)}
						<li class="flex items-start gap-3">
							<HugeiconsIcon
								icon={File02Icon}
								class="mt-0.5 size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
							<div class="min-w-0">
								<p class="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
									{document.label}
									{#if document.required}
										<Badge variant="secondary">Required</Badge>
									{/if}
								</p>
								<p class="mt-0.5 text-sm leading-5 text-muted-foreground">
									{document.note}
								</p>
							</div>
						</li>
					{/each}
				</ul>
			</section>
		</div>
	</div>
</article>
