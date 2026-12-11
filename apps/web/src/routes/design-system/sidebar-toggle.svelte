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
	class="sidebar-toggle relative size-8 shrink-0 overflow-hidden p-0"
	onclick={() => sidebar.toggle()}
	aria-label="Toggle Sidebar"
>
	<img
		src="/catalyst-logo.png"
		alt=""
		class="toggle-logo absolute inset-0 m-auto size-7 object-contain"
	/>
	<span
		class="toggle-chevron absolute inset-0 grid place-items-center {sidebar.state ===
		'collapsed'
			? 'is-collapsed'
			: ''}"
	>
		<HugeiconsIcon icon={ChevronLeftIcon} />
	</span>
</Button>

<style>
	.toggle-logo {
		opacity: 0;
		transform: scale(0.7);
	}
	.toggle-chevron {
		opacity: 0.45;
	}
	.toggle-chevron.is-collapsed {
		transform: rotate(180deg);
	}
	:global([data-state="collapsed"]) .toggle-logo {
		opacity: 1;
		transform: none;
	}
	:global([data-state="collapsed"]) .toggle-chevron {
		opacity: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.toggle-logo {
			transition:
				opacity 200ms ease,
				transform 200ms ease;
		}
		.toggle-chevron {
			transition:
				opacity 200ms ease,
				transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
		}
	}
</style>
