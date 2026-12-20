<script lang="ts">
	import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import BookmarkAdd01Icon from "@hugeicons/core-free-icons/BookmarkAdd01Icon";
	import BookmarkCheck02Icon from "@hugeicons/core-free-icons/BookmarkCheck02Icon";
	import Location01Icon from "@hugeicons/core-free-icons/Location01Icon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import SlidersHorizontalIcon from "@hugeicons/core-free-icons/SlidersHorizontalIcon";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
	import Wallet01Icon from "@hugeicons/core-free-icons/Wallet01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";
	import { SvelteSet } from "svelte/reactivity";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Popover from "#lib/components/ui/popover/index.js";

	import EmployerMark from "./employer-mark.svelte";
	import type { Listing } from "./internships.js";
	import JobDetail from "./job-detail.svelte";

	interface Props {
		listings: Listing[];
		selectedId: string;
		selectListing: (id: string) => void;
		savedIds: string[];
		toggleSaved: (id: string) => void;
		actions: Snippet;
		go: (screen: string) => void;
	}

	type TabValue = "recommended" | "all" | "companies";

	type AllowanceValue = "all" | "paid" | "unpaid";

	type DeadlineValue = "any" | "week" | "month";

	type SortValue = "match" | "newest" | "allowance" | "closing";

	let {
		listings,
		selectedId,
		selectListing,
		savedIds,
		toggleSaved,
		actions
	}: Props = $props();

	let query = $state("");
	let locationQuery = $state("");
	let submittedQuery = $state("");
	let submittedLocation = $state("");

	let filter = $state<TabValue>(
		untrack(() => {
			const initial = listings.find((listing) => listing.id === selectedId);

			return initial?.recommended === false ? "all" : "recommended";
		})
	);

	let allowance = $state<AllowanceValue>("all");
	let skillFilters = $state<string[]>([]);
	let deadlineFilter = $state<DeadlineValue>("any");
	let minSlots = $state(0);
	let sort = $state<SortValue>("match");
	let expanded = $state(false);
	let mobileDetail = $state(false);
	let filterVersion = $state(0);

	const tabs: { value: TabValue; label: string }[] = [
		{ value: "recommended", label: "Recommended" },
		{ value: "all", label: "All internships" },
		{ value: "companies", label: "Companies" }
	];

	const allowanceOptions: { value: AllowanceValue; label: string }[] = [
		{ value: "all", label: "All" },
		{ value: "paid", label: "Paid" },
		{ value: "unpaid", label: "Unpaid" }
	];

	const deadlineOptions: { value: DeadlineValue; label: string }[] = [
		{ value: "any", label: "Any deadline" },
		{ value: "week", label: "Within 7 days" },
		{ value: "month", label: "Within 30 days" }
	];

	const slotOptions: { value: number; label: string }[] = [
		{ value: 0, label: "Any slots" },
		{ value: 1, label: "1 or more" },
		{ value: 2, label: "2 or more" },
		{ value: 5, label: "5 or more" }
	];

	const sortOptions: { value: SortValue; label: string }[] = [
		{ value: "match", label: "Best match" },
		{ value: "newest", label: "Newest" },
		{ value: "allowance", label: "Allowance" },
		{ value: "closing", label: "Closing soon" }
	];

	const allSkills = $derived([...new Set(listings.flatMap((listing) => listing.skills))].toSorted());
	const sortLabel = $derived(sortOptions.find((option) => option.value === sort)?.label ?? "Best match");
	const companyView = $derived(filter === "companies");
	const selected = $derived(listings.find((listing) => listing.id === selectedId));

	const syntheticToday = Date.parse("Dec 12, 2026");

	const shortDeadline = (value: string) => {
		const parts = value.split(" ");
		const month = parts[0] ?? "";
		const day = (parts[1] ?? "").replace(",", "");

		return `${month} ${day}`.trim();
	};

	const deadlineDays = (value: string) => {
		const time = Date.parse(value);

		if (Number.isNaN(time)) {
			return Number.POSITIVE_INFINITY;
		}

		return Math.ceil((time - syntheticToday) / 86_400_000);
	};

	const sortListings = (items: Listing[]) => {
		if (sort === "newest") {
			return items.toSorted((a, b) => a.daysAgo - b.daysAgo);
		}

		if (sort === "allowance") {
			return items.toSorted((a, b) => b.allowance - a.allowance);
		}

		if (sort === "closing") {
			return items.toSorted((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
		}

		return items.toSorted((a, b) => Number(b.recommended) - Number(a.recommended));
	};

	const visibleListings = $derived.by(() => {
		const term = submittedQuery.trim().toLowerCase();
		const place = submittedLocation.trim().toLowerCase();
		let items = listings;

		if (filter === "recommended") {
			items = items.filter((listing) => listing.recommended);
		}

		if (filter === "companies") {
			const seen = new SvelteSet<string>();
			items = items.filter((listing) => {
				if (seen.has(listing.company)) {
					return false;
				}

				seen.add(listing.company);

				return true;
			});
		}

		if (term) {
			items = items.filter((listing) =>
				[
					listing.role,
					listing.company,
					listing.location,
					listing.description,
					listing.industry,
					listing.qualification,
					...listing.skills
				].some((value) => value.toLowerCase().includes(term))
			);
		}

		if (place) {
			items = items.filter((listing) => listing.location.toLowerCase().includes(place));
		}

		if (allowance === "paid") {
			items = items.filter((listing) => listing.allowance > 0);
		}

		if (allowance === "unpaid") {
			items = items.filter((listing) => listing.allowance === 0);
		}

		if (skillFilters.length > 0) {
			items = items.filter((listing) => skillFilters.some((skill) => listing.skills.includes(skill)));
		}

		if (deadlineFilter !== "any") {
			const limit = deadlineFilter === "week" ? 7 : 30;
			items = items.filter((listing) => deadlineDays(listing.deadline) <= limit);
		}

		if (minSlots > 0) {
			items = items.filter((listing) => listing.slots >= minSlots);
		}

		return sortListings(items);
	});

	const hasResults = $derived(visibleListings.length > 0);

	const isSaved = (id: string) => savedIds.includes(id);

	const savedLabel = (listing: Listing) =>
		isSaved(listing.id) ? `Remove ${listing.company} from saved` : `Save ${listing.company}`;

	const noteFilterChange = () => {
		filterVersion += 1;
	};

	const runSearch = () => {
		submittedQuery = query;
		submittedLocation = locationQuery;

		if (filter === "recommended") {
			filter = "all";
		}

		noteFilterChange();
	};

	const setFilter = (value: TabValue) => {
		filter = value;
		noteFilterChange();
	};

	const setAllowance = (value: AllowanceValue) => {
		allowance = value;
		noteFilterChange();
	};

	const setDeadline = (value: DeadlineValue) => {
		deadlineFilter = value;
		noteFilterChange();
	};

	const setSlots = (value: number) => {
		minSlots = value;
		noteFilterChange();
	};

	const toggleSkill = (skill: string) => {
		skillFilters = skillFilters.includes(skill)
			? skillFilters.filter((item) => item !== skill)
			: [...skillFilters, skill];
		noteFilterChange();
	};

	const clearFilters = () => {
		query = "";
		locationQuery = "";
		submittedQuery = "";
		submittedLocation = "";
		allowance = "all";
		skillFilters = [];
		deadlineFilter = "any";
		minSlots = 0;
		filter = "all";
		expanded = false;
		mobileDetail = false;
		noteFilterChange();
	};

	const handleSelect = (id: string) => {
		expanded = false;
		mobileDetail = true;
		selectListing(id);
	};

	const showResults = () => {
		expanded = false;
		mobileDetail = false;
	};

	const toggleExpand = () => {
		expanded = !expanded;
	};

	$effect(() => {
		if (filterVersion === 0) {
			return;
		}

		const visible = visibleListings;

		if (visible.length === 0) {
			return;
		}

		if (visible.some((listing) => listing.id === selectedId)) {
			return;
		}

		const [next] = visible;

		if (next) {
			expanded = false;
			selectListing(next.id);
		}
	});
</script>

<div class="w-full">
	<h1 class="text-[26px] font-semibold tracking-tight">Explore internships</h1>

	<div
		class="mt-4 flex h-auto w-full flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-1.5 shadow-sm ring-1 ring-muted/50 lg:h-14 lg:flex-nowrap"
	>
		<HugeiconsIcon
			icon={Search01Icon}
			class="ml-2 size-4 shrink-0 text-muted-foreground"
			aria-hidden="true"
		/>
		<Input
			class="h-10 min-w-0 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
			placeholder="Job title, skill or company"
			aria-label="Job title, skill or company (optional)"
			bind:value={query}
			onkeydown={(event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					runSearch();
				}
			}}
		/>
		<div class="h-6 w-px shrink-0 bg-border" aria-hidden="true"></div>
		<HugeiconsIcon
			icon={Location01Icon}
			class="size-4 shrink-0 text-muted-foreground"
			aria-hidden="true"
		/>
		<Input
			class="h-10 min-w-0 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
			placeholder="City or municipality"
			aria-label="City or municipality (optional)"
			bind:value={locationQuery}
			onkeydown={(event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					runSearch();
				}
			}}
		/>
		<Button class="h-10 shrink-0 px-7" onclick={runSearch}>Search</Button>
	</div>

	<div class="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-border lg:flex-nowrap">
		<div class="flex flex-wrap items-center gap-1">
			{#each tabs as tab (tab.value)}
				<Button
					variant="ghost"
					size="sm"
					aria-pressed={filter === tab.value}
					class="-mb-px h-auto rounded-none border-b-2 px-3 pt-1 pb-2 text-sm {filter === tab.value
						? 'border-b-primary border-x-transparent border-t-transparent font-semibold text-foreground'
						: 'border-transparent text-muted-foreground hover:text-foreground'}"
					onclick={() => setFilter(tab.value)}
				>
					{tab.label}
				</Button>
			{/each}
		</div>
		<div class="flex items-center gap-2 pb-2">
			<Popover.Root>
				<Popover.Trigger>
					{#snippet child({ props })}
						<Button
							variant="outline"
							size="sm"
							{...props}
							class="h-8 gap-1.5 border-border px-2.5 text-xs"
						>
							<HugeiconsIcon icon={Wallet01Icon} class="size-3.5" aria-hidden="true" />
							Allowance
						</Button>
					{/snippet}
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Content align="end" class="w-52 p-2">
						<p class="mb-1.5 px-1 text-xs font-semibold">Allowance</p>
						<div class="space-y-0.5">
							{#each allowanceOptions as option (option.value)}
								<Button
									variant={allowance === option.value ? "secondary" : "ghost"}
									size="sm"
									class="w-full justify-start"
									onclick={() => setAllowance(option.value)}
								>
									{option.label}
								</Button>
							{/each}
						</div>
					</Popover.Content>
				</Popover.Portal>
			</Popover.Root>

			<Popover.Root>
				<Popover.Trigger>
					{#snippet child({ props })}
						<Button
							variant="outline"
							size="sm"
							{...props}
							class="h-8 gap-1.5 border-border px-2.5 text-xs"
						>
							<HugeiconsIcon icon={SlidersHorizontalIcon} class="size-3.5" aria-hidden="true" />
							More filters
						</Button>
					{/snippet}
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Content align="end" class="w-72 p-3">
						<p class="text-xs font-semibold">Skills</p>
						<div class="mt-2 flex flex-wrap gap-1.5">
							{#each allSkills as skill (skill)}
								<Button
									variant={skillFilters.includes(skill) ? "secondary" : "outline"}
									size="xs"
									aria-pressed={skillFilters.includes(skill)}
									onclick={() => toggleSkill(skill)}
								>
									{skill}
								</Button>
							{/each}
						</div>
						<p class="mt-4 text-xs font-semibold">Deadline</p>
						<div class="mt-2 space-y-0.5">
							{#each deadlineOptions as option (option.value)}
								<Button
									variant={deadlineFilter === option.value ? "secondary" : "ghost"}
									size="sm"
									class="w-full justify-start"
									onclick={() => setDeadline(option.value)}
								>
									{option.label}
								</Button>
							{/each}
						</div>
						<p class="mt-4 text-xs font-semibold">Open slots</p>
						<div class="mt-2 flex flex-wrap gap-1.5">
							{#each slotOptions as option (option.value)}
								<Button
									variant={minSlots === option.value ? "secondary" : "outline"}
									size="xs"
									aria-pressed={minSlots === option.value}
									onclick={() => setSlots(option.value)}
								>
									{option.label}
								</Button>
							{/each}
						</div>
						<div class="mt-4 border-t border-border pt-3">
							<Button variant="outline" size="sm" class="w-full" onclick={clearFilters}>
								Clear filters
							</Button>
						</div>
					</Popover.Content>
				</Popover.Portal>
			</Popover.Root>
		</div>
	</div>

	{#if hasResults}
	<div class="mt-5 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
		<div class="{expanded ? 'hidden' : ''} {mobileDetail ? 'hidden lg:block' : ''} min-w-0">
			<div class="mb-3 flex items-center justify-between gap-2">
				<p class="text-sm font-semibold">
					{#if companyView}
						{visibleListings.length} {visibleListings.length === 1 ? "company" : "companies"}
					{:else}
						{visibleListings.length} {visibleListings.length === 1 ? "internship" : "internships"}
					{/if}
				</p>
				<Popover.Root>
					<Popover.Trigger>
						{#snippet child({ props })}
							<Button
								variant="outline"
								size="sm"
								{...props}
								class="h-8 gap-1.5 border-border px-2.5 text-xs"
							>
								<HugeiconsIcon icon={ArrowDown01Icon} class="size-3.5" aria-hidden="true" />
								{sortLabel}
							</Button>
						{/snippet}
					</Popover.Trigger>
					<Popover.Portal>
						<Popover.Content align="end" class="w-44 p-1.5">
							{#each sortOptions as option (option.value)}
								<Button
									variant={sort === option.value ? "secondary" : "ghost"}
									size="sm"
									class="w-full justify-start"
									onclick={() => (sort = option.value)}
								>
									{option.label}
								</Button>
							{/each}
						</Popover.Content>
					</Popover.Portal>
				</Popover.Root>
			</div>

			<div class="space-y-3 pr-0.5 lg:h-[calc(100dvh-292px)] lg:min-h-[520px] lg:overflow-y-auto">
				{#if hasResults}
					{#each visibleListings as listing (listing.id)}
						<div
							class="relative rounded-xl border p-4 transition-colors {selectedId === listing.id
								? 'border-primary bg-primary/5'
								: 'border-border bg-card hover:bg-muted/40'}"
						>
							<Button
								variant="ghost"
								class="absolute inset-0 z-0 h-full w-full justify-start rounded-xl p-0 hover:bg-transparent"
								aria-label={companyView
									? `View ${listing.company} profile`
									: `View ${listing.role}`}
								aria-pressed={selectedId === listing.id}
								onclick={() => handleSelect(listing.id)}
							></Button>
							<div class="pointer-events-none relative z-10 flex flex-col gap-2">
								<div class="flex items-start gap-3">
									<EmployerMark company={listing.company} />
									<div class="min-w-0 flex-1">
										<p class="flex items-center gap-1.5 whitespace-normal break-words pr-7 text-[17px] font-semibold leading-snug">
											{companyView ? listing.company : listing.role}
											<span class="sr-only">Verified company</span>
											<HugeiconsIcon
												icon={Tick02Icon}
												class="size-3.5 shrink-0 text-primary"
												aria-hidden="true"
											/>
										</p>
										<p class="mt-0.5 truncate text-xs text-muted-foreground">
											{companyView ? `${listing.role} · ${listing.industry}` : listing.company}
										</p>
									</div>
								</div>
								<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
									<HugeiconsIcon
										icon={Location01Icon}
										class="size-3.5 shrink-0"
										aria-hidden="true"
									/>
									<span class="truncate">{listing.location} · {listing.setup}</span>
								</p>
								<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
									<span class="text-sm font-semibold text-primary dark:text-state-info-ink">
										{listing.allowance > 0 ? `₱${listing.allowance} / day` : "Unpaid"}
									</span>
									<span class="flex items-center gap-1 text-xs text-muted-foreground">
										<HugeiconsIcon icon={UserGroupIcon} class="size-3.5" aria-hidden="true" />
										{listing.slots} {listing.slots === 1 ? "slot" : "slots"}
									</span>
								</div>
								<div class="flex flex-wrap gap-1.5">
									{#each listing.skills.slice(0, 3) as skill (skill)}
										<span class="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
											{skill}
										</span>
									{/each}
								</div>
								<div class="flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
									<span>Posted {listing.daysAgo === 1 ? "1 day ago" : `${listing.daysAgo} days ago`}</span>
									<span>Apply by {shortDeadline(listing.deadline)}</span>
								</div>
							</div>
							<Button
								variant="ghost"
								size="icon"
								class="absolute top-3 right-3 z-20 size-7"
								aria-label={savedLabel(listing)}
								aria-pressed={isSaved(listing.id)}
								onclick={() => toggleSaved(listing.id)}
							>
								<HugeiconsIcon
									icon={isSaved(listing.id) ? BookmarkCheck02Icon : BookmarkAdd01Icon}
									class="size-4"
									aria-hidden="true"
								/>
							</Button>
						</div>
					{/each}
				{:else}
					<div class="rounded-xl border border-dashed p-6 text-center">
						<p class="text-sm text-muted-foreground">No internships match your filters.</p>
						<Button variant="outline" size="sm" class="mt-3" onclick={clearFilters}>
							Clear filters
						</Button>
					</div>
				{/if}
			</div>
		</div>

		<div
			class="{mobileDetail || expanded ? 'block' : 'hidden'} min-w-0 lg:block {expanded
				? 'lg:col-span-2'
				: ''} lg:h-[calc(100dvh-292px)] lg:min-h-[520px]"
		>
			{#if mobileDetail || expanded}
				<Button
					variant="ghost"
					size="sm"
					class="mb-2 gap-1.5 lg:hidden"
					onclick={showResults}
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
					Back to results
				</Button>
			{/if}
			{#key selectedId}
				<div class="rounded-xl border bg-card lg:h-full lg:overflow-y-auto">
					{#if hasResults && selected}
						<JobDetail
							job={selected}
							saved={isSaved(selected.id)}
							{toggleSaved}
							{actions}
							{companyView}
							{expanded}
							{toggleExpand}
						/>
					{:else}
						<div class="flex min-h-[320px] flex-col items-center justify-center gap-3 p-6 text-center">
							<p class="text-sm text-muted-foreground">No internship to show yet.</p>
							<Button variant="outline" size="sm" onclick={clearFilters}>Clear filters</Button>
						</div>
					{/if}
				</div>
			{/key}
		</div>
	</div>
	{:else}
		<div class="mt-5 rounded-xl border border-dashed p-6 text-center">
			<p class="text-sm text-muted-foreground">No internships match your filters.</p>
			<Button variant="outline" size="sm" class="mt-3" onclick={clearFilters}>
				Clear filters
			</Button>
		</div>
	{/if}
</div>
