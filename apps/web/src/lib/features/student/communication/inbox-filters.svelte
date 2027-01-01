<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";

	import { cn } from "#lib/utils.js";

	import { inboxViewHref } from "./helpers.ts";
	import type { InboxFilterState } from "./helpers.ts";

	interface Props {
		basePath: string;
		filters: InboxFilterState;
	}

	let { basePath, filters }: Props = $props();

	const views = [
		{ key: "all" as const, label: "All" },
		{ key: "unread" as const, label: "Unread" },
	] as const;

	const hrefFor = (view: (typeof views)[number]["key"]) =>
		inboxViewHref(
			basePath,
			{ category: "all", q: "", view: filters.view },
			view
		);
</script>

<nav
	aria-label="Conversation views"
	class="flex items-center gap-1 rounded-lg bg-muted p-1"
>
	{#each views as view (view.key)}
		<a
			href={resolve(toAppPath(hrefFor(view.key)))}
			aria-current={filters.view === view.key ? "page" : undefined}
			class={cn(
				"inline-flex min-h-10 items-center justify-center rounded-md px-4 text-sm no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
				filters.view === view.key
					? "border border-border bg-background font-semibold text-foreground"
					: "border border-transparent text-muted-foreground hover:text-foreground"
			)}
		>
			{view.label}
		</a>
	{/each}
</nav>