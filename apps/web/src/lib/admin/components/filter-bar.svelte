<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { untrack } from "svelte";
	import type { Snippet } from "svelte";

	interface Option {
		value: string;
		label: string;
	}

	interface Props {
		search?: string;
		searchLabel?: string;
		status?: string;
		statuses?: readonly Option[];
		children?: Snippet;
	}

	let { search = "", searchLabel = "Search", status, statuses, children }: Props = $props();

	let selectedStatus = $state(untrack(() => status ?? ""));
</script>

<form method="GET" class="flex flex-wrap items-end gap-3">
	<div class="min-w-56 flex-1">
		<Input
			name="search"
			type="search"
			value={search}
			placeholder={searchLabel}
			aria-label={searchLabel}
		/>
	</div>
	{#if statuses && status !== undefined}
		<Select.Root type="single" name="status" bind:value={selectedStatus}>
			<Select.Trigger aria-label="Status">
				<Select.Value />
			</Select.Trigger>
			<Select.Content>
				{#each statuses as option (option.value)}
					<Select.Item value={option.value}>{option.label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	{/if}
	{@render children?.()}
	<Button type="submit" variant="outline">Filter</Button>
</form>
