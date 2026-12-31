<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import { untrack } from "svelte";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { cn } from "#lib/utils.js";

	import {
		noticeCategoryOptions,
		noticeFiltersHref,
	} from "./helpers.ts";
	import type { NoticeFiltersData } from "./types.ts";

	interface Props {
		filters: NoticeFiltersData;
	}

	let { filters }: Props = $props();

	let search = $state(untrack(() => filters.search));
	let category = $state(untrack(() => filters.category ?? "all"));
	let from = $state(untrack(() => filters.from));
	let to = $state(untrack(() => filters.to));

	$effect(() => {
		const {
			category: nextCategory,
			from: nextFrom,
			search: nextSearch,
			to: nextTo,
		} = filters;

		search = nextSearch;
		category = nextCategory ?? "all";
		from = nextFrom;
		to = nextTo;
	});

	const id = $props.id();

	const views = [
		{ key: "all" as const, label: "All" },
		{ key: "unread" as const, label: "Unread" },
	];
</script>

<nav aria-label="Notification views" class="flex gap-4 border-b border-border">
	{#each views as view (view.key)}
		<a
			href={resolve(toAppPath(noticeFiltersHref(filters, { view: view.key })))}
			aria-current={filters.view === view.key ? "page" : undefined}
			class={cn(
				"inline-flex h-10 items-center border-b-2 px-1 text-sm no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
				filters.view === view.key
					? "border-state-info-ink bg-state-info-soft font-semibold text-foreground"
					: "border-transparent text-muted-foreground hover:text-foreground"
			)}
		>
			{view.label}
		</a>
	{/each}
</nav>

<form
	method="GET"
	action="/student/notifications"
	novalidate
	class="flex flex-col gap-3"
>
	<input type="hidden" name="view" value={filters.view} />
	<Field.FieldGroup class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
		<FormField id={`${id}-search`} label="Search notifications" optional>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="q"
					bind:value={search}
					placeholder="Title, body or record"
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				/>
			{/snippet}
		</FormField>
		<FormField id={`${id}-category`} label="Category" optional>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<NativeSelect.Root
					id={fieldId}
					name="category"
					bind:value={category}
					class="w-full"
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				>
					<NativeSelect.Option value="all">All categories</NativeSelect.Option>
					{#each noticeCategoryOptions as option (option.key)}
						<NativeSelect.Option value={option.key}>
							{option.label}
						</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
			{/snippet}
		</FormField>
		<FormField id={`${id}-from`} label="From date" optional>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					type="date"
					name="from"
					bind:value={from}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				/>
			{/snippet}
		</FormField>
		<FormField id={`${id}-to`} label="To date" optional>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					type="date"
					name="to"
					bind:value={to}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				/>
			{/snippet}
		</FormField>
	</Field.FieldGroup>
	<div class="flex flex-wrap items-center gap-2">
		<Button type="submit" variant="outline" class="min-h-11">
			<HugeiconsIcon
				icon={Search01Icon}
				data-icon="inline-start"
				aria-hidden="true"
			/>
			Apply filters
		</Button>
		<Button href="/student/notifications" variant="ghost" class="min-h-11">
			Clear filters
		</Button>
	</div>
</form>
