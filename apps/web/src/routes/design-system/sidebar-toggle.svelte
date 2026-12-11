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
	class="sidebar-toggle size-8 shrink-0"
	onclick={() => sidebar.toggle()}
	aria-label="Toggle Sidebar"
>
	<HugeiconsIcon
		icon={ChevronLeftIcon}
		class="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] {sidebar.state ===
		'collapsed'
			? 'rotate-180'
			: ''}"
	/>
</Button>
