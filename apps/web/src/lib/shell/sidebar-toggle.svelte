<script lang="ts">
	import SidebarLeftIcon from "@hugeicons/core-free-icons/SidebarLeftIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";

	interface Props {
		collapsed: boolean;
		onToggle: () => void;
	}

	let { collapsed, onToggle }: Props = $props();
</script>

<Button
	variant="ghost"
	size="icon"
	class="sidebar-toggle relative size-10 shrink-0 cursor-pointer overflow-hidden p-0"
	onclick={onToggle}
	aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
	aria-pressed={collapsed}
>
	<img
		src="/catalyst-logo.png"
		alt=""
		class="toggle-logo absolute inset-0 m-auto size-10 object-contain"
	/>
	<span class="toggle-chevron absolute inset-0 grid place-items-center">
		<HugeiconsIcon icon={SidebarLeftIcon} class="size-5" aria-hidden="true" />
	</span>
</Button>