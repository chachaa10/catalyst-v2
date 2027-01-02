<script lang="ts">
 import EmailOptions from "#lib/features/broadcast-email.svelte";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import AnnouncementRow from "#lib/features/student/announcements/announcement-row.svelte";
	import { announcementListHref } from "#lib/features/student/announcements/filters.ts";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { cn } from "#lib/utils.js";

	import type { PageData,ActionData } from "./$types";

	interface Props {
		data: PageData;form:ActionData;
	}

	let { data,form }: Props = $props();
	const loaded = $derived(await data.deferred);

	const audienceOptions = [
		{ label: "All", value: "all" },
		{ label: "School", value: "school" },
		{ label: "My adviser", value: "adviser" },
	] as const;

	const viewOptions = [
		{ label: "Active", value: "active" },
		{ label: "Archive", value: "archive" },
	] as const;

	const filters = $derived(loaded.filters);

	const items = $derived(
		loaded.result.kind === "ready" ? loaded.result.value.items : []
	);

	const counts = $derived(
		loaded.result.kind === "ready"
			? loaded.result.value.counts
			: { active: 0, archived: 0 }
	);

	const hasFilters = $derived(
		filters.q.length > 0 || filters.audience !== "all"
	);

	const clearHref = $derived(
		announcementListHref({ audience: "all", q: "", view: filters.view })
	);
</script>

<svelte:head>
	<title>Announcements · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Announcements"
		description="Read updates from the school and your adviser. Announcements are one-way notices."
	>
		<a
			href={resolve(toAppPath("/student/requests/new"))}
			class={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
		>
			Ask a question
		</a>
	</PageHeader>
<EmailOptions/>
{#if form?.message}<p role="status">{form.message}</p>{:else if form?.problem}<p role="alert">{form.problem}</p>{/if}

	{#if loaded.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load announcements"
			description={loaded.result.message}
			href={loaded.retryHref}
			actionLabel="Try again"
		/>
	{:else}
		<div class="flex flex-col gap-4">
			<div class="flex flex-wrap items-end justify-between gap-4">
				<nav aria-label="Announcement audience" class="flex flex-wrap gap-2">
					{#each audienceOptions as option (option.value)}
						{@const active = filters.audience === option.value}
						<a
							href={resolve(toAppPath(announcementListHref(filters, { audience: option.value })))}
							aria-current={active ? "page" : undefined}
							class={cn(
								"inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
								active
									? "border-primary bg-primary/5 font-medium text-foreground"
									: "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
							)}
						>
							{#if active}
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									class="size-4 text-primary"
									aria-hidden="true"
								/>
							{/if}
							{option.label}
						</a>
					{/each}
				</nav>

				<nav aria-label="Announcement view" class="flex items-center gap-4">
					{#each viewOptions as option (option.value)}
						{@const active = filters.view === option.value}
						<a
							href={resolve(toAppPath(announcementListHref(filters, { view: option.value })))}
							aria-current={active ? "page" : undefined}
							class={cn(
								"inline-flex min-h-11 items-center gap-1.5 border-b-2 px-0.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
								active
									? "border-primary font-semibold text-foreground"
									: "border-transparent text-muted-foreground hover:text-foreground"
							)}
						>
							{option.label}
							<span class="font-mono text-xs">
								{option.value === "active" ? counts.active : counts.archived}
							</span>
						</a>
					{/each}
				</nav>
			</div>

			<form
				method="GET"
				action="/student/announcements"
				class="flex flex-col gap-2 sm:flex-row sm:items-end"
			>
				{#if filters.audience !== "all"}
					<input type="hidden" name="audience" value={filters.audience} />
				{/if}
				{#if filters.view !== "active"}
					<input type="hidden" name="view" value={filters.view} />
				{/if}
				<FormField class="sm:max-w-md" id="announcement-search" label="Search announcements" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="q"
							value={filters.q}
							placeholder="Search by title or message"
							class="min-h-11"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<div class="flex flex-wrap items-center gap-2">
					<Button type="submit" class="min-h-11">
						<HugeiconsIcon
							icon={Search01Icon}
							class="size-4"
							aria-hidden="true"
						/>
						Search
					</Button>
					{#if hasFilters}
						<a
							href={resolve(toAppPath(clearHref))}
							class={cn(buttonVariants({ variant: "ghost" }), "min-h-11")}
						>
							Clear filters
						</a>
					{/if}
				</div>
			</form>

			{#if items.length === 0}
				{#if hasFilters}
					<FeedbackState
						kind="empty"
						title="No announcements match these filters"
						description="Try another search or clear the filters."
						href={clearHref}
						actionLabel="Clear filters"
					/>
				{:else if filters.view === "archive"}
					<FeedbackState
						kind="empty"
						title="No archived announcements"
						description="Expired and archived notices will appear here."
						href="/student/announcements"
						actionLabel="View active announcements"
					/>
				{:else}
					<FeedbackState
						kind="empty"
						title="No announcements yet"
						description="Updates from the school and your adviser will appear here."
						href="/student/requests/new"
						actionLabel="Ask a question"
					/>
				{/if}
			{:else}
				<ul
					class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
				>
					{#each items as item (item.slug)}
						<AnnouncementRow
							{item}
							showArchiveState={filters.view === "archive"}
						/>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</div>
