<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import BadgeCheckIcon from "@hugeicons/core-free-icons/BadgeCheckIcon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { navigating } from "$app/state";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";

	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import type { ExploreCompaniesData } from "./types.ts";
	import { buildCompanyHref, buildPostingsHref } from "./view.ts";

	interface Props {
		data: ExploreCompaniesData;
	}

	let { data }: Props = $props();

	const clearHref = $derived(buildPostingsHref({ tab: "companies" }));

	let queryText = $state(untrack(() => data.query.q));
	let locationText = $state(untrack(() => data.query.location));
	let industryValue = $state(untrack(() => data.query.industry));

	$effect(() => {
		queryText = data.query.q;
		locationText = data.query.location;
		industryValue = data.query.industry;
	});

	const industryOptions = $derived([
		{ label: "All industries", value: "all" },
		...data.result.industries.map((industry) => ({
			label: industry,
			value: industry
		}))
	]);

	const isNavigating = $derived(
		navigating.to !== null &&
			navigating.to.url.pathname.startsWith("/student/postings")
	);

	const pageHref = (page: number) =>
		buildPostingsHref({
			industry: data.query.industry,
			location: data.query.location,
			page,
			q: data.query.q,
			tab: "companies"
		});
</script>

<section class="flex flex-col gap-4">
	<div class="rounded-xl border border-border bg-card p-3 shadow-sm">
		<form method="GET" action="/student/postings" novalidate>
			<input type="hidden" name="tab" value="companies" />
			<Field.FieldGroup class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.8fr)_minmax(0,0.85fr)_auto] lg:items-end">
				<FormField
					id="companies-q"
					label="Company, industry or location"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="q"
							bind:value={queryText}
							placeholder="Search verified companies"
							class="h-9"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField id="companies-industry" label="Industry" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root
							type="single"
							name="industry"
							bind:value={industryValue}
							items={industryOptions}
						>
							<Select.Trigger
								{id}
								class="min-h-9 w-full justify-between"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="All industries" />
							</Select.Trigger>
							<Select.Content>
								<Select.Group>
									{#each industryOptions as option (option.value)}
										<Select.Item value={option.value} label={option.label}>
											{option.label}
										</Select.Item>
									{/each}
								</Select.Group>
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<FormField
					id="companies-location"
					label="City or municipality"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="location"
							bind:value={locationText}
							placeholder="City or municipality"
							class="h-9"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<Button type="submit" class="h-9 px-4">
					<HugeiconsIcon icon={Search01Icon} data-icon="inline-start" aria-hidden="true" />
					Search companies
				</Button>
			</Field.FieldGroup>
		</form>
	</div>

	{#if isNavigating}
		<div class="grid gap-4 md:grid-cols-2" aria-hidden="true">
			{#each Array(4) as _, index (index)}
				<div class="rounded-xl border border-border bg-card p-4 shadow-sm">
					<div class="flex items-start gap-3">
						<Skeleton class="size-11 rounded-[10px]" />
						<div class="flex flex-1 flex-col gap-2">
							<Skeleton class="h-4 w-2/3" />
							<Skeleton class="h-3 w-1/2" />
							<Skeleton class="h-3 w-3/4" />
						</div>
					</div>
				</div>
			{/each}
		</div>
	{:else if data.result.total === 0}
		<FeedbackState
			kind="empty"
			title="No verified companies match these filters"
			description="Try another company name, industry or location."
			href={clearHref}
			actionLabel="Clear company filters"
		/>
	{:else}
		<div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
			<p class="text-xs font-medium text-muted-foreground">
				{data.result.total}
				{data.result.total === 1 ? "verified company" : "verified companies"}
			</p>
			{#if data.result.pageCount > 1}
				<p class="font-mono text-xs text-muted-foreground">
					Page {data.result.page} of {data.result.pageCount}
				</p>
			{/if}
		</div>

		<div class="grid gap-4 md:grid-cols-2">
			{#each data.result.items as company (company.slug)}
				<a
					href={resolve(toAppPath(buildCompanyHref(company.slug)))}
					class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm outline-none transition-colors hover:border-primary/30 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
				>
					<div class="flex items-start gap-3">
						<EmployerMark name={company.name} />
						<div class="min-w-0 flex-1">
							<h2 class="text-[15px] leading-snug font-semibold text-foreground">
								{company.name}
							</h2>
							<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
								<span class="inline-flex items-center gap-1 font-medium text-state-info-ink">
									<HugeiconsIcon icon={BadgeCheckIcon} class="size-3.5" aria-hidden="true" />
									Verified company
								</span>
								<span aria-hidden="true">·</span>
								<span>{company.industry}</span>
							</p>
						</div>
					</div>

					<p class="flex items-start gap-1.5 text-sm text-muted-foreground">
						<HugeiconsIcon icon={MapPinIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>{company.address}</span>
					</p>

					{#if company.description}
						<p class="line-clamp-2 text-sm leading-6 text-muted-foreground">
							{company.description}
						</p>
					{/if}

					<p class="mt-auto text-sm font-medium text-foreground">
						{company.activeOpenings > 0
							? `${company.activeOpenings} ${company.activeOpenings === 1 ? "active opening" : "active openings"}`
							: "No active openings"}
					</p>
				</a>
			{/each}
		</div>

		{#if data.result.pageCount > 1}
			<nav
				aria-label="Company pages"
				class="flex flex-wrap items-center justify-between gap-2"
			>
				{#if data.result.page > 1}
					<Button href={pageHref(data.result.page - 1)} variant="outline" size="sm">
						Previous page
					</Button>
				{:else}
					<span></span>
				{/if}
				<p class="font-mono text-xs text-muted-foreground">
					Page {data.result.page} of {data.result.pageCount}
				</p>
				{#if data.result.page < data.result.pageCount}
					<Button href={pageHref(data.result.page + 1)} variant="outline" size="sm">
						Next page
					</Button>
				{/if}
			</nav>
		{/if}
	{/if}
</section>
