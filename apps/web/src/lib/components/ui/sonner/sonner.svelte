<script lang="ts">
	import { mode } from "mode-watcher";
	import { Toaster as Sonner } from 'svelte-sonner';
import type { ToasterProps as SonnerProps } from 'svelte-sonner';
	import Loader2Icon from '@lucide/svelte/icons/loader-2';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import OctagonXIcon from '@lucide/svelte/icons/octagon-x';
	import InfoIcon from '@lucide/svelte/icons/info';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';

	type Defined<T> = {
		[K in keyof T]: Exclude<T[K], undefined>;
	};

	function defined<T extends object>(value: T): Defined<T>;
	function defined<T extends object>(value: T) {
		const result: Partial<T> = {};

		for (const key in value) {
			if (Object.hasOwn(value, key) && value[key] !== undefined) {
				result[key] = value[key];
			}
		}

		return result;
	}

	let { ...restProps }: SonnerProps = $props();

	const forwardedProps = $derived(defined(restProps));
</script>

<Sonner
	theme={mode.current ?? "system"}
	class="toaster group"
	style="--normal-bg: var(--color-popover); --normal-text: var(--color-popover-foreground); --normal-border: var(--color-border);"
	toastOptions={{
		classes: {
			toast: "cn-toast",
		},
	}}
	{...forwardedProps}
>
	{#snippet loadingIcon()}
		<Loader2Icon class="size-4 animate-spin" />
	{/snippet}
	{#snippet successIcon()}
		<CircleCheckIcon class="size-4" />
	{/snippet}
	{#snippet errorIcon()}
		<OctagonXIcon class="size-4" />
	{/snippet}
	{#snippet infoIcon()}
		<InfoIcon class="size-4" />
	{/snippet}
	{#snippet warningIcon()}
		<TriangleAlertIcon class="size-4" />
	{/snippet}
</Sonner>
