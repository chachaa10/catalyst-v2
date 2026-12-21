<script lang="ts">
	import { page } from "$app/state";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { adminPageIcon } from "#lib/admin/page-icons.ts";
	import type { Snippet } from "svelte";

	interface Props {
		title: string;
		description?: string;
		children?: Snippet;
	}

	let { title, description, children }: Props = $props();

	const RouteIcon = $derived(adminPageIcon(page.url.pathname));
</script>

<div class="admin-page-header flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
	<div class="flex min-w-0 items-center gap-3">
		<span
			aria-hidden="true"
			class="grid size-[42px] shrink-0 place-items-center rounded-[12px] bg-[var(--admin-group-soft)] text-[var(--admin-group-ink)]"
		>
			<HugeiconsIcon icon={RouteIcon} class="size-[22px]" />
		</span>
		<div class="min-w-0">
			<h1 class="text-2xl leading-[29px] font-semibold text-foreground">{title}</h1>
			{#if description}
				<p class="mt-[2px] max-w-3xl text-[13px] leading-[18px] text-muted-foreground">{description}</p>
			{/if}
		</div>
	</div>
	{#if children}
		<div class="admin-page-header-actions flex flex-wrap items-center gap-2">{@render children()}</div>
	{/if}
</div>
