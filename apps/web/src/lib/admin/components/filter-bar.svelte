<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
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

	const items = $derived(
		(statuses ?? []).map((option) => ({ label: option.label, value: option.value })),
	);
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
		<Select name="status" {items} defaultValue={status}>
			<SelectTrigger aria-label="Status">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{#each statuses as option (option.value)}
					<SelectItem value={option.value}>{option.label}</SelectItem>
				{/each}
			</SelectContent>
		</Select>
	{/if}
	{@render children?.()}
	<Button type="submit">Filter</Button>
</form>
