<script lang="ts">
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";
</script>

<div role="status">
	<span class="sr-only">Loading internship details</span>
	<div class="flex flex-col gap-4 p-5 sm:p-6" aria-hidden="true">
		<div class="flex items-start gap-3.5">
			<Skeleton class="size-14 rounded-[10px]" />
			<div class="flex flex-1 flex-col gap-2">
				<Skeleton class="h-7 w-3/4" />
				<Skeleton class="h-3 w-1/2" />
				<Skeleton class="h-3 w-2/5" />
			</div>
		</div>
		<div class="flex gap-2">
			<Skeleton class="h-9 w-20" />
			<Skeleton class="h-9 w-24" />
			<Skeleton class="h-9 w-28" />
		</div>
		<div class="grid grid-cols-2 gap-4 sm:grid-cols-3">
			{#each Array(6) as _, index (index)}
				<div class="flex flex-col gap-2">
					<Skeleton class="h-3 w-2/3" />
					<Skeleton class="h-4 w-1/2" />
				</div>
			{/each}
		</div>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="flex flex-col gap-2">
				<Skeleton class="h-4 w-1/3" />
				<Skeleton class="h-3 w-full" />
				<Skeleton class="h-3 w-5/6" />
				<Skeleton class="h-3 w-2/3" />
			</div>
			<div class="flex flex-col gap-2">
				<Skeleton class="h-4 w-1/3" />
				<Skeleton class="h-3 w-full" />
				<Skeleton class="h-3 w-4/5" />
				<Skeleton class="h-3 w-2/3" />
			</div>
		</div>
		<Skeleton class="h-14 w-full rounded-xl" />
	</div>
</div>
