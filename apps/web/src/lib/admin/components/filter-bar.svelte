<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { page } from "$app/state";
	import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FilterSelect from "./filter-select.svelte";
	import { buttonVariants } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { untrack } from "svelte";
	import type { Snippet } from "svelte";

	interface Option {
		value: string;
		label: string;
	}

	interface Props {
		search?: string;
		searchLabel?: string;
		searchPlaceholder?: string;
		status?: string;
		statuses?: readonly Option[];
		hasActiveFilters?: boolean;
		children?: Snippet;
	}

	let {
		search,
		searchLabel = "Search (optional)",
		searchPlaceholder,
		status,
		statuses,
		hasActiveFilters,
		children,
	}: Props = $props();

	let selectedStatus = $state(untrack(() => status ?? ""));

	$effect(() => {
		if (status !== undefined) {
			selectedStatus = status;
		}
	});

	const hasFilters = $derived(Boolean(search) || Boolean(status) || (hasActiveFilters ?? false));
</script>

<form novalidate method="GET" class="flex flex-wrap items-center gap-2">
	{#if search !== undefined}
		<div class="relative min-w-48 flex-1 sm:max-w-80">
			<HugeiconsIcon
				icon={Search01Icon}
				class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				aria-hidden="true"
			/>
			<Input
				name="search"
				type="search"
				value={search}
				placeholder={searchPlaceholder ?? searchLabel}
				aria-label={searchLabel}
				class="h-9 pl-9!"
				onkeydown={(event) => {
					if (event.key === "Enter") {
						event.preventDefault();
						event.currentTarget.closest("form")?.requestSubmit();
					}
				}}
			/>
		</div>
	{/if}
	{#if statuses && status !== undefined}
		<FilterSelect
			name="status"
			label="Status"
			icon={Tag01Icon}
			options={statuses}
			bind:value={selectedStatus}
		/>
	{/if}
	{@render children?.()}
	{#if hasFilters}
		<a href={resolve(toAppPath(page.url.pathname))} class={buttonVariants({ variant: "ghost", size: "lg" })} aria-label="Clear filters">
			<HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start" aria-hidden="true" />
			Clear
		</a>
	{/if}
</form>
