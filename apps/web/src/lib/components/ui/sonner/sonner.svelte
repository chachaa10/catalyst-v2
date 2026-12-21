<script lang="ts">
	import { mode } from "mode-watcher";
	import { Toaster as Sonner, type ToasterProps as SonnerProps } from "svelte-sonner";
	import { HugeiconsIcon } from "@hugeicons/svelte"
	import Loading03Icon from '@hugeicons/core-free-icons/Loading03Icon';
	import CheckmarkCircle02Icon from '@hugeicons/core-free-icons/CheckmarkCircle02Icon';
	import MultiplicationSignCircleIcon from '@hugeicons/core-free-icons/MultiplicationSignCircleIcon';
	import InformationCircleIcon from '@hugeicons/core-free-icons/InformationCircleIcon';
	import Alert02Icon from '@hugeicons/core-free-icons/Alert02Icon';
	import type { HTMLOlAttributes } from "svelte/elements";

	type SonnerOwnProps = Omit<SonnerProps, keyof HTMLOlAttributes | "style" | "id">;
	type SonnerWrapperProps = SonnerOwnProps &
		Omit<HTMLOlAttributes, keyof SonnerOwnProps | "style" | "id" | "dir"> &
		Pick<SonnerProps, "style" | "id" | "dir">;

	let {
		theme,
		class: className = "toaster group",
		style = "--normal-bg: var(--color-popover); --normal-text: var(--color-popover-foreground); --normal-border: var(--color-border);",
		toastOptions = {
			classes: {
				toast: "cn-toast",
			},
		},
		...restProps
	}: SonnerWrapperProps = $props();

	const effectiveTheme = $derived(theme ?? mode.current);
</script>

<Sonner
	class={className}
	{style}
	{toastOptions}
	{...(effectiveTheme !== undefined ? { theme: effectiveTheme } : {})}
	{...restProps}
>
	{#snippet loadingIcon()}
		<HugeiconsIcon icon={Loading03Icon} strokeWidth={2} class="size-4 animate-spin" />
	{/snippet}
	{#snippet successIcon()}
		<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} class="size-4" />
	{/snippet}
	{#snippet errorIcon()}
		<HugeiconsIcon icon={MultiplicationSignCircleIcon} strokeWidth={2} class="size-4" />
	{/snippet}
	{#snippet infoIcon()}
		<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} class="size-4" />
	{/snippet}
	{#snippet warningIcon()}
		<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} class="size-4" />
	{/snippet}
</Sonner>
