<script lang="ts">
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { toAppPath } from "#lib/navigation/app-path.js";

	import type { AppBreadcrumb } from "./types.ts";

	interface Props {
		crumbs: readonly AppBreadcrumb[];
	}

	let { crumbs }: Props = $props();
</script>

<nav aria-label="Breadcrumb" class="min-w-0 flex-1">
	<ol
		class="flex min-w-0 items-center gap-1.5 overflow-hidden text-sm whitespace-nowrap text-muted-foreground"
	>
		{#each crumbs as crumb, index (index)}
			<li class="flex min-w-0 items-center gap-1.5">
				{#if index > 0}
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						class="size-4 shrink-0 rtl:rotate-180"
						aria-hidden="true"
					/>
				{/if}
				{#if index === crumbs.length - 1}
					<span aria-current="page" class="truncate font-semibold text-foreground">
						{crumb.label}
					</span>
				{:else if crumb.href}
					<a
						href={resolve(toAppPath(crumb.href))}
						class="inline-flex h-11 max-w-48 items-center truncate rounded-md underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
					>
						{crumb.label}
					</a>
				{:else}
					<span class="truncate">{crumb.label}</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>
