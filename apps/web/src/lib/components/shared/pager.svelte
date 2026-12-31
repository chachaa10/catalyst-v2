<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { buttonVariants } from "#lib/components/ui/button/index.js";
	import { cn } from "#lib/utils.js";

	interface Props {
		basePath: string;
		search?: string;
		status?: string;
		params?: Record<string, string>;
		page: number;
		pageCount: number;
		size?: number;
	}

	let {
		basePath,
		search = "",
		status = "",
		params = {},
		page,
		pageCount,
		size,
	}: Props = $props();

	const hrefFor = (target: number) => {
		const query = new URLSearchParams();

		if (search) {
			query.set("search", search);
		}

		if (status) {
			query.set("status", status);
		}

		for (const [key, value] of Object.entries(params)) {
			if (value) {
				query.set(key, value);
			}
		}

		if (size !== undefined) {
			query.set("size", String(size));
		}

		query.set("page", String(target));

		return `${basePath}?${query.toString()}`;
	};

	const currentPage = $derived(Math.min(Math.max(1, page), Math.max(1, pageCount)));
	const canGoBack = $derived(currentPage > 1);
	const canGoForward = $derived(currentPage < pageCount);
	const controlClass = buttonVariants({ variant: "outline", size: "sm" });
	const disabledControlClass = "pointer-events-none opacity-50";
</script>

{#if pageCount > 1}
	<nav aria-label="Pages" class="flex flex-wrap items-center gap-3">
		<div class="ml-auto flex flex-wrap items-center gap-2">
			<span class="font-mono text-[11px] text-muted-foreground">Page {currentPage} of {pageCount}</span>
			{#if canGoBack}
				<a href={resolve(toAppPath(hrefFor(1)))} class={controlClass}>First</a>
				<a href={resolve(toAppPath(hrefFor(currentPage - 1)))} class={controlClass}>Prev</a>
			{:else}
				<span aria-disabled="true" class={cn(controlClass, disabledControlClass)}>First</span>
				<span aria-disabled="true" class={cn(controlClass, disabledControlClass)}>Prev</span>
			{/if}
			{#if canGoForward}
				<a href={resolve(toAppPath(hrefFor(currentPage + 1)))} class={controlClass}>Next</a>
				<a href={resolve(toAppPath(hrefFor(pageCount)))} class={controlClass}>Last</a>
			{:else}
				<span aria-disabled="true" class={cn(controlClass, disabledControlClass)}>Next</span>
				<span aria-disabled="true" class={cn(controlClass, disabledControlClass)}>Last</span>
			{/if}
		</div>
	</nav>
{/if}
