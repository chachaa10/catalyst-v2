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
		inboxCategoryOptions,
		inboxViewHref,
		inboxViewOptions,
	} from "./helpers.ts";
	import type { InboxFilterState } from "./helpers.ts";

	interface Props {
		basePath: string;
		filters: InboxFilterState;
	}

	let { basePath, filters }: Props = $props();

	let query = $state(untrack(() => filters.q));
	let category = $state(untrack(() => filters.category));

	$effect(() => {
		const { category: nextCategory, q: nextQuery } = filters;
		query = nextQuery;
		category = nextCategory;
	});

	const id = $props.id();
</script>

<nav aria-label="Conversation views" class="flex gap-4 border-b border-border">
	{#each inboxViewOptions as option (option.key)}
		<a
			href={resolve(toAppPath(inboxViewHref(basePath, filters, option.key)))}
			aria-current={filters.view === option.key ? "page" : undefined}
			class={cn(
				"inline-flex h-10 items-center border-b-2 px-1 text-sm no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
				filters.view === option.key
					? "border-state-info-ink bg-state-info-soft font-semibold text-foreground"
					: "border-transparent text-muted-foreground hover:text-foreground"
			)}
		>
			{option.label}
		</a>
	{/each}
</nav>

<form method="GET" action={basePath} novalidate class="flex flex-col gap-3">
	<input type="hidden" name="view" value={filters.view} />
	<Field.FieldGroup class="gap-3">
		<FormField id={`${id}-search`} label="Search conversations" optional>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="q"
					bind:value={query}
					placeholder="Company, participant, title or record"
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
					{#each inboxCategoryOptions as option (option.key)}
						<NativeSelect.Option value={option.key}>
							{option.label}
						</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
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
		<Button href={basePath} variant="ghost" class="min-h-11">
			Clear filters
		</Button>
	</div>
</form>
