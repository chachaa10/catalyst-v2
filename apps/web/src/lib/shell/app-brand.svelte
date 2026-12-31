<script lang="ts">
	interface Props {
		description: string;
		logoOnly?: boolean;
		name?: string;
		size?: "lg" | "md" | "sm";
	}

	let {
		description,
		logoOnly = false,
		name = "Catalyst",
		size = "md",
	}: Props = $props();

	const logoClass = $derived(size === "lg" ? "size-11" : "size-10");

	const titleClasses = {
		lg: "text-xl leading-6 font-bold",
		md: "text-base leading-5 font-bold",
		sm: "truncate text-sm leading-5 font-semibold",
	} as const;

	const titleClass = $derived(titleClasses[size]);
</script>

{#if logoOnly}
	<img
		src="/catalyst-logo.png"
		alt="Catalyst"
		class="shrink-0 object-contain {logoClass}"
	/>
{:else}
	<div class="flex min-w-0 items-center gap-3">
		<img
			src="/catalyst-logo.png"
			alt=""
			class="shrink-0 object-contain {logoClass}"
		/>
		<div class="min-w-0">
			<p class={titleClass}>{name}</p>
			<p class="truncate text-xs leading-4 text-muted-foreground">{description}</p>
		</div>
	</div>
{/if}
