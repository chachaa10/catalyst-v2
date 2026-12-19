<script lang="ts">
	let { company, large = false }: { company: string; large?: boolean } = $props();

	const marksByCompany = new Map<string, string>([
		["northline studio", "northline"],
		["fieldnote systems", "fieldnote"],
		["pixel grove", "pixel-grove"],
		["lumen health", "coral-sun"],
		["cobalt qa", "chevrons"],
		["riverstone analytics", "cyan-cross"],
		["bayan networks", "rings"],
		["ardent systems", "amber-bars"],
		["sprout collective", "compass"]
	]);

	const resolveMark = (name: string) => {
		const key = name.trim().toLowerCase();

		return marksByCompany.get(key) ?? "compass";
	};

	const mark = $derived(resolveMark(company));
	const size = $derived(large ? 54 : 44);
</script>

<svg
	aria-hidden="true"
	width={size}
	height={size}
	viewBox="0 0 44 44"
	class="shrink-0 rounded-[10px]"
	fill="none"
	xmlns="http://www.w3.org/2000/svg"
>
	{#if mark === "northline"}
		<rect width="44" height="44" rx="10" fill="#1d4ed8" />
		<path d="M12 32V12h6l8 11V12h6v20h-6L18 21v11h-6Z" fill="#ffffff" />
	{:else if mark === "fieldnote"}
		<rect width="44" height="44" rx="10" fill="#065f46" />
		<path d="M13 12h16l-5 7H8l5-7Z" fill="#ffffff" />
		<path d="M15 20.5h16l-5 7H10l5-7Z" fill="#ffffff" fill-opacity="0.85" />
		<path d="M17 29h16l-5 7H12l5-7Z" fill="#ffffff" fill-opacity="0.7" />
	{:else if mark === "pixel-grove"}
		<rect width="44" height="44" rx="10" fill="#6d28d9" />
		<rect x="18" y="18" width="9" height="9" fill="#ffffff" />
		<rect x="11" y="11" width="6" height="6" fill="#ffffff" />
		<rect x="20" y="9" width="7" height="5" fill="#ffffff" />
		<rect x="29" y="15" width="6" height="6" fill="#ffffff" />
		<rect x="9" y="24" width="6" height="6" fill="#ffffff" />
		<rect x="25" y="29" width="8" height="6" fill="#ffffff" />
		<rect x="15" y="31" width="5" height="5" fill="#ffffff" />
	{:else if mark === "coral-sun"}
		<rect width="44" height="44" rx="10" fill="#f26d5b" />
		<circle cx="22" cy="22" r="7.5" fill="#ffffff" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" transform="rotate(45 22 22)" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" transform="rotate(90 22 22)" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" transform="rotate(135 22 22)" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" transform="rotate(180 22 22)" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" transform="rotate(225 22 22)" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" transform="rotate(270 22 22)" />
		<path d="M21 4h2l1.5 7h-5L21 4Z" fill="#ffffff" transform="rotate(315 22 22)" />
	{:else if mark === "chevrons"}
		<rect width="44" height="44" rx="10" fill="#111114" />
		<path d="M9 11h6l10 11-10 11H9l10-11L9 11Z" fill="#ffffff" />
		<path d="M17 11h6l10 11-10 11h-6l10-11-10-11Z" fill="#ffffff" fill-opacity="0.7" />
		<path d="M25 11h5l8 11-8 11h-5l8-11-8-11Z" fill="#ffffff" fill-opacity="0.45" />
	{:else if mark === "cyan-cross"}
		<rect width="44" height="44" rx="10" fill="#0891b2" />
		<path d="M18 7h8v11h11v8H26v11h-8V26H7v-8h11V7Z" fill="#ffffff" />
	{:else if mark === "rings"}
		<rect width="44" height="44" rx="10" fill="#7e22ce" />
		<path
			d="M17 9a9 9 0 1 0 0 18 9 9 0 1 0 0-18Zm0 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 1 1 0-9Z"
			fill="#ffffff"
			fill-rule="evenodd"
		/>
		<path
			d="M27 16a9 9 0 1 0 0 18 9 9 0 1 0 0-18Zm0 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 1 1 0-9Z"
			fill="#ffffff"
			fill-rule="evenodd"
		/>
	{:else if mark === "amber-bars"}
		<rect width="44" height="44" rx="10" fill="#d97706" />
		<rect x="9" y="23" width="6" height="12" fill="#ffffff" />
		<rect x="19" y="15" width="6" height="20" fill="#ffffff" />
		<rect x="29" y="9" width="6" height="26" fill="#ffffff" />
	{:else}
		<rect width="44" height="44" rx="10" fill="#12305e" />
		<path d="M22 6l7 16-7 16-7-16 7-16Z" fill="#ffffff" />
		<path d="M22 14l4 8-4 8-4-8 4-8Z" fill="#12305e" />
		<circle cx="22" cy="22" r="2" fill="#ffffff" />
	{/if}
</svg>
