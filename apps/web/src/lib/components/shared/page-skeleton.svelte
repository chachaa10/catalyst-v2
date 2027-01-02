<script lang="ts">
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";

	interface Props {
		class?: string | undefined;
		label?: string | undefined;
		rows?: number | undefined;
	}

	let { class: className, label = "Loading page", rows = 3 }: Props = $props();

	const items = $derived(Array.from({ length: rows }, (_, index) => index));
</script>

<div role="status" aria-live="polite" aria-busy="true" class="flex flex-col gap-6 {className ?? ''}">
	<span class="sr-only">{label}</span>
	<div aria-hidden="true" class="flex flex-col gap-6">
		<div class="flex flex-col gap-2">
			<Skeleton class="h-8 w-56 max-w-full" />
			<Skeleton class="h-4 w-80 max-w-full" />
		</div>
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each items as item (item)}
				<div class="flex flex-col gap-3 rounded-lg border bg-card p-4">
					<Skeleton class="h-5 w-32 max-w-full" />
					<Skeleton class="h-4 w-full" />
					<Skeleton class="h-4 w-2/3" />
				</div>
			{/each}
		</div>
	</div>
</div>
