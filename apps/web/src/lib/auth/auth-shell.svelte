<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	interface Props {
		backHref?: string | undefined;
		backLabel?: string;
		children: Snippet;
		lead: string;
		title: string;
		wide?: boolean;
	}

	let {
		backHref,
		backLabel = "Back to sign in",
		children,
		lead,
		title,
		wide = false,
	}: Props = $props();
</script>

<div class={["auth-card", wide && "auth-card-wide"]}>
	{#if backHref}
		<a
			href={resolve(toAppPath(backHref))}
			class="auth-back inline-flex min-h-9 items-center gap-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
		>
			<HugeiconsIcon
				icon={ArrowLeft01Icon}
				class="size-4 shrink-0"
				aria-hidden="true"
			/>
			{backLabel}
		</a>
	{/if}
	<div class="auth-heading">
		<h1>{title}</h1>
		<p class="auth-lead">{lead}</p>
	</div>
	{@render children()}
</div>
