<script lang="ts">
	import { ChevronLeftIcon } from "@hugeicons/core-free-icons";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { useSidebar } from "#lib/components/ui/sidebar/index.js";

	const sidebar = useSidebar();
</script>

<Button
	variant="ghost"
	size="icon"
	class="sidebar-toggle group relative size-9 shrink-0 overflow-hidden p-0"
	onclick={() => sidebar.toggle()}
	aria-label="Toggle Sidebar"
>
	<img
		src="/catalyst-logo.png"
		alt="Catalyst"
		class="absolute inset-0 m-auto size-8 object-contain transition duration-200 group-hover:scale-75 group-hover:opacity-0 group-focus-visible:scale-75 group-focus-visible:opacity-0"
	/>
	<span
		class="absolute inset-0 grid place-items-center opacity-0 transition duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 {sidebar.state ===
		'collapsed'
			? 'rotate-180'
			: ''}"
	>
		<HugeiconsIcon icon={ChevronLeftIcon} />
	</span>
</Button>
