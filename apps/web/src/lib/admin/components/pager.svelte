<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import MoreHorizontalCircle01Icon from "@hugeicons/core-free-icons/MoreHorizontalCircle01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { buttonVariants } from "#lib/components/ui/button/index.js";
	import { cn } from "#lib/utils.js";

	interface Props {
		basePath: string;
		search?: string;
		status?: string;
		page: number;
		pageCount: number;
	}

	let { basePath, search = "", status = "", page, pageCount }: Props = $props();

	const hrefFor = (target: number) => {
		const params = new URLSearchParams();

		if (search) {
			params.set("search", search);
		}

		if (status) {
			params.set("status", status);
		}

		params.set("page", String(target));

		return `${basePath}?${params.toString()}`;
	};

	const items = $derived.by(() => {
		const pages = new Set([1, pageCount, page - 1, page, page + 1]);

		const sorted = [...pages]
			.filter((value) => value >= 1 && value <= pageCount)
			.toSorted((a, b) => a - b);

		const withGaps: (number | "ellipsis-start" | "ellipsis-end")[] = [];

		for (const [index, value] of sorted.entries()) {
			const previous = sorted[index - 1];

			if (previous !== undefined && value - previous > 1) {
				withGaps.push(index === 1 ? "ellipsis-start" : "ellipsis-end");
			}

			withGaps.push(value);
		}

		return withGaps;
	});
</script>

{#if pageCount > 1}
	<nav aria-label="Pages" data-slot="pagination" class="mx-auto flex w-full justify-center">
		<ul class="flex items-center gap-1">
			<li>
				<a
					href={hrefFor(Math.max(1, page - 1))}
					aria-label="Previous page"
					class={cn(buttonVariants({ variant: "ghost", size: "default" }), "pl-1.5!")}
				>
					<HugeiconsIcon
						icon={ArrowLeft01Icon}
						strokeWidth={2}
						data-icon="inline-start"
						class="cn-rtl-flip"
					/>
					<span class="hidden sm:block">Previous</span>
				</a>
			</li>
			{#each items as item (item)}
				<li>
					{#if typeof item === "string"}
						<span
							aria-hidden="true"
							data-slot="pagination-ellipsis"
							class="flex size-8 items-center justify-center [&_svg:not([class*='size-'])]:size-4"
						>
							<HugeiconsIcon icon={MoreHorizontalCircle01Icon} strokeWidth={2} />
							<span class="sr-only">More pages</span>
						</span>
					{:else}
						<a
							href={hrefFor(item)}
							aria-current={item === page ? "page" : undefined}
							data-active={item === page}
							class={buttonVariants({
								size: "icon",
								variant: item === page ? "outline" : "ghost",
							})}
						>
							{item}
						</a>
					{/if}
				</li>
			{/each}
			<li>
				<a
					href={hrefFor(Math.min(pageCount, page + 1))}
					aria-label="Next page"
					class={cn(buttonVariants({ variant: "ghost", size: "default" }), "pr-1.5!")}
				>
					<span class="hidden sm:block">Next</span>
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						strokeWidth={2}
						data-icon="inline-end"
						class="cn-rtl-flip"
					/>
				</a>
			</li>
		</ul>
	</nav>
{/if}
