<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import BadgeCheckIcon from "@hugeicons/core-free-icons/BadgeCheckIcon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";

	import type { CompanyProfileData } from "./types.ts";
	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { allowanceSummary } from "#lib/features/student/recruitment/shared/format.ts";
	import {
		buildPostingHref,
		postingKeySkills,
		safeWebsiteHref
	} from "./view.ts";

	interface Props {
		data: CompanyProfileData;
	}

	let { data }: Props = $props();

	const websiteHref = $derived(
		data.kind === "ready" ? safeWebsiteHref(data.company.website) : null
	);
</script>

{#if data.kind === "error"}
	<div class="flex flex-col gap-5">
		<PageHeader title="Company profile" description="Verified company information." />
		<FeedbackState
			kind="error"
			title="We could not load this company"
			description={data.message}
			href="/student/postings?tab=companies"
			actionLabel="Back to companies"
		/>
	</div>
{:else}
	<div class="flex flex-col gap-5">
		<PageHeader title={data.company.name} description="Verified company profile">
			<Button href="/student/postings?tab=companies" variant="outline">
				Back to companies
			</Button>
		</PageHeader>

		<section class="rounded-xl border border-border bg-card p-6">
			<div class="flex flex-wrap items-start gap-4">
				<EmployerMark large name={data.company.name} />
				<div class="min-w-0 flex-1">
					<h2 class="text-xl leading-snug font-semibold text-foreground">
						{data.company.name}
					</h2>
					<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
						<span class="inline-flex items-center gap-1 font-medium text-state-info-ink">
							<HugeiconsIcon icon={BadgeCheckIcon} class="size-4" aria-hidden="true" />
							Verified company
						</span>
						<span aria-hidden="true">·</span>
						<span>{data.company.industry}</span>
					</p>
				</div>
			</div>

			{#if data.company.description}
				<p class="mt-4 text-sm leading-6 text-foreground/80">
					{data.company.description}
				</p>
			{/if}

			<Separator class="my-5" />

			<dl class="grid gap-4 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						Industry
					</dt>
					<dd class="mt-1 text-sm font-medium text-foreground">
						{data.company.industry}
					</dd>
				</div>
				<div>
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						Business location
					</dt>
					<dd class="mt-1 flex items-start gap-1.5 text-sm font-medium text-foreground">
						<HugeiconsIcon icon={MapPinIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>{data.company.address}</span>
					</dd>
				</div>
				{#if data.company.website}
					<div class="sm:col-span-2">
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Website
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{#if websiteHref}
								<a
									href={resolve(toAppPath(websiteHref))}
									target="_blank"
									rel="noopener noreferrer"
									class="inline-flex items-center gap-1 break-all text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
								>
									{data.company.website}
									<HugeiconsIcon icon={ArrowRight01Icon} class="size-3.5 shrink-0" aria-hidden="true" />
								</a>
							{:else}
								<span class="break-all text-muted-foreground">{data.company.website}</span>
							{/if}
						</dd>
					</div>
				{/if}
			</dl>
		</section>

		<section aria-labelledby="company-openings-heading" class="flex flex-col gap-3">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 id="company-openings-heading" class="text-lg font-semibold text-foreground">
					Active openings
				</h2>
				<p class="text-sm text-muted-foreground">
					{data.company.activeOpenings}
					{data.company.activeOpenings === 1 ? "opening" : "openings"}
				</p>
			</div>

			{#if data.company.openings.length === 0}
				<FeedbackState
					kind="empty"
					title="No active openings right now"
					description="This verified company has no available published openings at the moment."
					href="/student/postings?tab=companies"
					actionLabel="Browse other companies"
				/>
			{:else}
				<ul class="flex flex-col gap-3">
					{#each data.company.openings as posting (posting.slug)}
						{@const allowance = allowanceSummary(
							posting.allowanceCentavos,
							posting.allowanceContext
						)}
						{@const skills = postingKeySkills(
							posting.requiredSkills,
							posting.preferredSkills
						).slice(0, 3)}
						<li>
							<a
								href={resolve(toAppPath(buildPostingHref(posting.slug)))}
								class="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
							>
								<div class="flex flex-wrap items-start justify-between gap-2">
									<h3 class="text-[17px] leading-snug font-semibold text-foreground">
										{posting.title}
									</h3>
									<span class="text-sm font-semibold text-primary">
										{posting.allowanceCentavos === null
											? "Allowance not stated"
											: posting.allowanceCentavos === 0
												? "Unpaid"
												: `${allowance.label} · ${allowance.period}`}
									</span>
								</div>
								<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
									<HugeiconsIcon icon={MapPinIcon} class="size-3.5 shrink-0" aria-hidden="true" />
									<span>{posting.location} · Onsite</span>
									<span aria-hidden="true">·</span>
									<span>{posting.remainingSlots} {posting.remainingSlots === 1 ? "slot" : "slots"} available</span>
									<span aria-hidden="true">·</span>
									<span>Apply by {formatStudentDate(posting.deadline)}</span>
								</p>
								{#if skills.length > 0}
									<div class="flex flex-wrap gap-1.5">
										{#each skills as skill (skill)}
											<Badge variant="secondary">{skill}</Badge>
										{/each}
									</div>
								{/if}
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="rounded-xl border border-border bg-card p-6" aria-labelledby="recruitment-info-heading">
			<h2 id="recruitment-info-heading" class="text-lg font-semibold text-foreground">
				Recruitment information
			</h2>
			<ul class="mt-3 flex list-disc flex-col gap-2 ps-5 text-sm leading-6 text-muted-foreground">
				<li>All Catalyst internship openings are onsite.</li>
				<li>Apply through Catalyst so your school can verify your eligibility and documents.</li>
				<li>The school requires an adviser-signed endorsement letter for internal applications.</li>
				<li>Company representatives and contact details are shared only through authorized application records.</li>
			</ul>
		</section>
	</div>
{/if}
