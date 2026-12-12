<script lang="ts">
	import {
		Pagination,
		PaginationEllipsis,
		PaginationItem,
		PaginationLink,
		PaginationList,
		PaginationNext,
		PaginationPrevious,
	} from "@ui-sdk/svelte/pagination";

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
		const sorted = [...pages].filter((value) => value >= 1 && value <= pageCount).toSorted((a, b) => a - b);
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
	<Pagination aria-label="Pages" totalPages={pageCount} {page}>
		<PaginationList>
			<PaginationItem>
				<PaginationPrevious href={hrefFor(Math.max(1, page - 1))} aria-label="Previous page" />
			</PaginationItem>
			{#each items as item (item)}
				<PaginationItem>
					{#if typeof item === "string"}
						<PaginationEllipsis />
					{:else}
						<PaginationLink href={hrefFor(item)} page={item}>{item}</PaginationLink>
					{/if}
				</PaginationItem>
			{/each}
			<PaginationItem>
				<PaginationNext href={hrefFor(Math.min(pageCount, page + 1))} aria-label="Next page" />
			</PaginationItem>
		</PaginationList>
	</Pagination>
{/if}
